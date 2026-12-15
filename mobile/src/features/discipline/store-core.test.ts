import { describe, expect, it } from 'vitest'

import { sampleEntry, samplePlan } from './store-fixtures'
import { createDisciplineCore, memoryKv } from './store-core'

const A = 'WalletAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1'
const B = 'WalletBbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2'
const NOW = 1_800_000_000

function core(legacy = memoryKv()) {
  const kv = memoryKv()
  return { c: createDisciplineCore(kv, legacy), kv, legacy }
}

describe('A1: plan and diary per verified wallet', () => {
  it('wallet B never sees wallet A’s plan, diary, offer or summaries, even for the same journey', () => {
    const { c } = core()
    c.open(A)
    c.savePlan(samplePlan(), NOW)
    c.addEntry(sampleEntry({ id: 'a1', journey: 1, wallet: A }))
    c.markPlanOffered()
    c.markSummarySeen(20)
    c.open(B)
    const b = c.state()
    expect(b.wallet).toBe(B)
    expect(b.versions).toEqual([])
    expect(b.diary).toEqual([])
    expect(b.planOffered).toBe(false)
    expect(b.summariesSeen).toBe(0)
    c.addEntry(sampleEntry({ id: 'b1', journey: 1, wallet: B }))
    c.open(A)
    expect(c.state().diary.map((e) => e.id)).toEqual(['a1'])
    expect(c.state().versions).toHaveLength(1)
    c.open(B)
    expect(c.state().diary.map((e) => e.id)).toEqual(['b1'])
  })

  it('a signed-out reader has its own guest scope', () => {
    const { c } = core()
    c.open(A)
    c.savePlan(samplePlan(), NOW)
    c.open(null)
    expect(c.state().wallet).toBeNull()
    expect(c.state().versions).toEqual([])
    c.savePlan(samplePlan(), NOW)
    c.open(A)
    expect(c.state().versions).toHaveLength(1)
  })

  it('the view in memory is replaced, not merged, when the session changes; listeners hear it', () => {
    const { c } = core()
    c.open(A)
    c.addEntry(sampleEntry({ id: 'a1', wallet: A }))
    let heard = 0
    c.subscribe(() => (heard += 1))
    c.open(B)
    expect(heard).toBeGreaterThan(0)
    expect(c.state().diary).toEqual([])
  })

  it('an entry opened by id belongs to the current wallet or is not shown', () => {
    const { c } = core()
    c.open(A)
    c.addEntry(sampleEntry({ id: 'a1', wallet: A }))
    expect(c.findEntry('a1')?.id).toBe('a1')
    c.open(B)
    expect(c.findEntry('a1')).toBeNull()
  })

  it('an entry written for another wallet is refused', () => {
    const { c } = core()
    c.open(A)
    expect(() => c.addEntry(sampleEntry({ id: 'x', wallet: B }))).toThrow()
    expect(c.state().diary).toEqual([])
  })

  it('existing phone-wide data moves to the wallet signed in at first start, once; entries of another wallet go to it', () => {
    const legacy = memoryKv()
    legacy.set('plan-versions-v1', JSON.stringify([{ plan: samplePlan(), savedAt: NOW, version: 1 }]))
    legacy.set(
      'diary-v1',
      JSON.stringify([sampleEntry({ id: 'mine', wallet: A }), sampleEntry({ id: 'theirs', wallet: B }), sampleEntry({ id: 'none', wallet: '' })]),
    )
    legacy.set('plan-offered-v1', 'true')
    const { c } = core(legacy)
    c.open(null) // signed out at first: nothing moves, the guest sees nothing
    expect(c.state().versions).toEqual([])
    expect(legacy.getString('diary-v1')).toBeDefined()
    c.open(A)
    expect(c.state().versions).toHaveLength(1)
    expect(c.state().planOffered).toBe(true)
    expect(c.state().diary.map((e) => e.id).sort()).toEqual(['mine', 'none'])
    expect(c.state().diary.every((e) => e.wallet === A)).toBe(true)
    expect(legacy.getAllKeys()).toEqual([])
    c.open(B)
    expect(c.state().diary.map((e) => e.id)).toEqual(['theirs'])
    expect(c.state().versions).toEqual([])
    c.open(A)
    expect(c.state().diary).toHaveLength(2) // once: nothing duplicated
  })

  it('clearing local data clears every wallet and the guest', () => {
    const { c } = core()
    c.open(A)
    c.savePlan(samplePlan(), NOW)
    c.open(B)
    c.savePlan(samplePlan(), NOW)
    c.clearAll()
    expect(c.state().versions).toEqual([])
    c.open(A)
    expect(c.state().versions).toEqual([])
  })
})
