import { describe, expect, it } from 'vitest'

import type { SignalRecord } from '@/features/data/api'
import { OWN_IDEA_CLAIM, OWN_IDEA_ID } from '@/features/paper/own-idea'

import { preTradeCheck } from './check'
import { buildEntry } from './diary'
import { entryRowText, isOwnIdea, ownIdeaSubject, signalSubject } from './subject'

const signal = {
  evidence_grade: 'B',
  id: 'sig1',
  market_id: 'SOL-USD-1H',
  rule_id: 'x',
  rule_name: 'Test rule',
  sl_pct: 0.01,
  tp_pct: 0.015,
} as unknown as SignalRecord

describe('T-PD-16: the plan check runs on a trade subject (a signal, or your own idea)', () => {
  it('a signal keeps its id, levels, grade and rule name', () => {
    expect(signalSubject(signal)).toMatchObject({ grade: 'B', id: 'sig1', market_id: 'SOL-USD-1H', own: false, sl_pct: 0.01, tp_pct: 0.015 })
  })
  it('an own idea has no signal id, no grade, and the claim "Own idea"', () => {
    expect(ownIdeaSubject({ market_id: 'ETH-USD-1H', sl_pct: 0.02, tp_pct: 0.03 })).toEqual({
      claim: OWN_IDEA_CLAIM,
      grade: null,
      id: OWN_IDEA_ID,
      market_id: 'ETH-USD-1H',
      own: true,
      sl_pct: 0.02,
      tp_pct: 0.03,
    })
    expect(isOwnIdea({ signalId: OWN_IDEA_ID })).toBe(true)
    expect(isOwnIdea({ signalId: 'sig1' })).toBe(false)
  })
  it('the diary entry of an own idea says "Own idea" where a signal trade has its rule name', () => {
    const s = ownIdeaSubject({ market_id: 'ETH-USD-1H', sl_pct: 0.02, tp_pct: 0.03 })
    const e = buildEntry({
      claim: s.claim,
      confirmedBreak: false,
      grade: s.grade,
      id: 'e1',
      journey: 2,
      key: 'ord_k1',
      nowSec: 1_800_000_000,
      planVersion: 3,
      reasoning: ' my idea ',
      rows: [],
      rules: [],
      signal: s,
      sizeUsd: 500,
      wallet: 'W',
    })
    expect(e).toMatchObject({ asset: 'ETH', claim: 'Own idea', grade: null, key: 'ord_k1', signalId: OWN_IDEA_ID })
  })
  it('the plan check grades an own idea the same way: its stop is the one checked', () => {
    const plan = {
      availableUsd: null,
      capitalUsd: 10_000,
      coins: {
        BTC: { anyTime: true, fromHour: 0, market: 'spot', on: false, toHour: 0 },
        ETH: { anyTime: true, fromHour: 0, market: 'spot', on: true, toHour: 0 },
        SOL: { anyTime: true, fromHour: 0, market: 'spot', on: true, toHour: 0 },
      },
      leverage: null,
      marginMode: 'cross',
      marginPerTradeUsd: 500,
      maxLossPerTradeUsd: 20,
      maxTradesPerDay: 3,
      monthlyTargetPct: null,
      rules: [],
      stopLossPct: 2,
      takeProfitPct: 3,
    } as never
    const s = ownIdeaSubject({ market_id: 'ETH-USD-1H', sl_pct: 0.02, tp_pct: 0.03 })
    const base = { limits: { maxLossPerTradeUsd: 20, maxTradesPerDay: 3 } as never, nowSec: 1_800_000_000, plan, sizeUsd: 500, tickedRuleIds: [], tradesToday: 0, tz: 0 }
    const ok = preTradeCheck({ ...base, asset: 'ETH', stopPct: s.sl_pct ?? 0 })
    const wide = preTradeCheck({ ...base, asset: 'ETH', stopPct: 0.1 })
    expect(ok.outcome).not.toBe(wide.outcome)
  })
})

describe('T-PD-18: an own idea is measured at your stop, also in entries saved before the fix', () => {
  it('the saved row text is shown with "at your stop" for an own idea, unchanged for a signal', () => {
    const row = { id: 'loss', state: 'pass', text: "Loss $10.00 at this signal's stop, within $20.00." } as never
    expect(entryRowText({ signalId: OWN_IDEA_ID }, row)).toBe('Loss $10.00 at your stop, within $20.00.')
    expect(entryRowText({ signalId: 'sig1' }, row)).toBe("Loss $10.00 at this signal's stop, within $20.00.")
  })
})
