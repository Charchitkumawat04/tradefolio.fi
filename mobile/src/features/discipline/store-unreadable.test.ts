import { describe, expect, it } from 'vitest'

import { sampleEntry, samplePlan } from './store-fixtures'
import { createDisciplineCore, memoryKv, StoreRefused } from './store-core'

const A = 'WalletAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1'
const NOW = 1_800_000_000
const PLAN_KEY = `w:${A}:plan-versions-v1`
const DIARY_KEY = `w:${A}:diary-v1`

function withRaw(raw: Record<string, string>) {
  const kv = memoryKv()
  for (const [k, v] of Object.entries(raw)) kv.set(k, v)
  const c = createDisciplineCore(kv, null)
  c.open(A)
  return { c, kv }
}

const goodPlan = JSON.stringify([{ plan: samplePlan(), savedAt: NOW, version: 1 }])
const goodDiary = JSON.stringify([sampleEntry({ wallet: A })])

describe('A2: a read that fails or does not validate is unreadable, never empty', () => {
  const badPlans: [string, string][] = [
    ['not JSON', '{oops'],
    ['not a list', JSON.stringify({ version: 1 })],
    ['a version without a number', JSON.stringify([{ plan: samplePlan(), savedAt: NOW, version: 'one' }])],
    ['a limit that is not a number', JSON.stringify([{ plan: samplePlan({ maxLossPerTradeUsd: '10' as never }), savedAt: NOW, version: 1 }])],
    ['a coin missing', JSON.stringify([{ plan: { ...samplePlan(), coins: {} }, savedAt: NOW, version: 1 }])],
  ]
  for (const [what, raw] of badPlans) {
    it(`a plan with ${what} is unreadable, and the diary is not published either`, () => {
      const { c } = withRaw({ [DIARY_KEY]: goodDiary, [PLAN_KEY]: raw })
      expect(c.state().status).toBe('unreadable')
      expect(c.state().unreadable).toEqual(['plan'])
      expect(c.state().versions).toEqual([])
      expect(c.state().diary).toEqual([])
    })
  }

  const badDiaries: [string, string][] = [
    ['not JSON', '[{'],
    ['an entry without an id', JSON.stringify([{ ...sampleEntry({ wallet: A }), id: 7 }])],
    ['an unknown state', JSON.stringify([{ ...sampleEntry({ wallet: A }), state: 'maybe' }])],
    ['a size that is not finite', JSON.stringify([{ ...sampleEntry({ wallet: A }), sizeUsd: null }])],
  ]
  for (const [what, raw] of badDiaries) {
    it(`a diary with ${what} is unreadable, and the plan is not published either`, () => {
      const { c } = withRaw({ [DIARY_KEY]: raw, [PLAN_KEY]: goodPlan })
      expect(c.state().status).toBe('unreadable')
      expect(c.state().unreadable).toEqual(['diary'])
      expect(c.state().versions).toEqual([])
    })
  }

  it('both good: ready, both published', () => {
    const { c } = withRaw({ [DIARY_KEY]: goodDiary, [PLAN_KEY]: goodPlan })
    expect(c.state().status).toBe('ready')
    expect(c.state().versions).toHaveLength(1)
    expect(c.state().diary).toHaveLength(1)
  })

  it('unreadable data is kept as it is and every write is refused', () => {
    const { c, kv } = withRaw({ [DIARY_KEY]: '[{', [PLAN_KEY]: goodPlan })
    expect(() => c.addEntry(sampleEntry({ wallet: A }))).toThrow(StoreRefused)
    expect(() => c.savePlan(samplePlan(), NOW)).toThrow(StoreRefused)
    expect(() => c.syncDiary([])).toThrow(StoreRefused)
    expect(kv.getString(DIARY_KEY)).toBe('[{')
    expect(kv.getString(PLAN_KEY)).toBe(goodPlan)
  })

  it('a retry reads again; the user may delete only what is unreadable', () => {
    const { c, kv } = withRaw({ [DIARY_KEY]: '[{', [PLAN_KEY]: goodPlan })
    c.open(A)
    expect(c.state().status).toBe('unreadable')
    c.deleteUnreadable()
    expect(kv.getString(DIARY_KEY)).toBeUndefined()
    expect(kv.getString(PLAN_KEY)).toBe(goodPlan)
    expect(c.state().status).toBe('ready')
    expect(c.state().versions).toHaveLength(1)
  })

  it('a write that fails to persist leaves memory as it was', () => {
    const kv = memoryKv()
    const c = createDisciplineCore(
      {
        ...kv,
        set: (k, v) => {
          if (k.endsWith('diary-v1')) throw new Error('disk full')
          kv.set(k, v)
        },
      },
      null,
    )
    c.open(A)
    expect(() => c.addEntry(sampleEntry({ wallet: A }))).toThrow()
    expect(c.state().diary).toEqual([])
  })
})
