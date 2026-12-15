// Fixtures for the store, count and send tests (T-PD-08 group A). Kept apart from test-fixtures.ts (group B's).

import type { DiaryEntry } from './diary'
import type { TradingPlan } from './plan'
import { PLAN } from './test-fixtures'

export const samplePlan = (over: Partial<TradingPlan> = {}): TradingPlan => ({ ...PLAN, ...over })

export function sampleEntry(over: Partial<DiaryEntry> = {}): DiaryEntry {
  return {
    asset: 'SOL',
    claim: 'Price broke above its 24h high',
    confirmedBreak: false,
    createdTs: 1_800_000_000,
    id: 'd-1',
    journey: 1,
    key: null,
    orderId: null,
    orderStatus: null,
    planVersion: 1,
    reasoning: 'Breakout on volume',
    result: null,
    rows: [],
    rules: [],
    signalId: 's-1',
    sizeUsd: 100,
    state: 'placed',
    wallet: 'WalletAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1',
    ...over,
  }
}
