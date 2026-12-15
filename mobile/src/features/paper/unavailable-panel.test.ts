import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { SignalRecord } from '@/features/data/api'
import { canPaperTrade } from '@/features/paper/order-plan'

import { unavailablePanel } from './unavailable-panel'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

const HOUR = 3600
const base = {
  direction: 'LONG',
  horizon_bars: 24,
  sl_pct: 0.01,
  status: 'OPEN',
  tp_pct: 0.015,
  trigger_close_ts: 1_000_000,
} as unknown as SignalRecord

// T-DT-05 A-11: a heading offered "Paper trade this plan" above "This signal is over", with nowhere to go next.
describe('paper order panel when no trade is possible (A-11)', () => {
  it('shows nothing extra when a paper trade is possible', () => {
    expect(unavailablePanel(canPaperTrade(base, 1_000_000 + HOUR))).toBeNull()
  })

  // T-DT-07 (SIMPLE_CHANGES.md §2.2, PO-5): the "See current signals" button is dropped; the back arrow does the same.
  it('a resolved signal: says it is over, without the action heading and without a button', () => {
    const p = unavailablePanel(canPaperTrade({ ...base, status: 'RESOLVED' } as SignalRecord, 1_000_000 + HOUR))
    // T-PD-16: and the way to a paper trade from your own idea.
    expect(p).toEqual({
      body: 'Discover has the current signals. You can also place a paper trade from your own idea.',
      offerCurrent: false,
      offerOwnIdea: true,
      title: 'This signal is over',
    })
  })

  it('a signal past its time limit is over too', () => {
    const p = unavailablePanel(canPaperTrade(base, 1_000_000 + 24 * HOUR))
    expect(p?.title).toBe('This signal is over')
    expect(p?.offerCurrent).toBe(false)
    expect(p?.offerOwnIdea).toBe(true)
  })

  it('any other reason keeps its own words and offers nothing it cannot do', () => {
    const p = unavailablePanel(canPaperTrade(base, 1_000_000 - 1))
    expect(p).toEqual({
      body: 'This signal is not active yet.',
      offerCurrent: false,
      offerOwnIdea: false,
      title: 'No paper trade from this signal',
    })
  })

  it('never titles the panel as the action it cannot take', () => {
    for (const s of [
      { ...base, status: 'RESOLVED' },
      { ...base, direction: 'SHORT' },
      { ...base, sl_pct: 0 },
    ]) {
      const p = unavailablePanel(canPaperTrade(s as SignalRecord, 1_000_000 + HOUR))
      expect(p?.title).not.toMatch(/^Paper trade/)
    }
  })

  it('the order card renders the panel, not the "Paper trade this plan" heading, when no trade is possible', () => {
    const src = read('src/features/paper/paper-order-card.tsx')
    const unavailableBranch = src.slice(src.indexOf('if (!check.ok)'), src.indexOf('if (!signedIn)'))
    expect(unavailableBranch).toMatch(/unavailablePanel\(/)
    expect(unavailableBranch).not.toMatch(/Paper trade this plan/)
    expect(unavailableBranch).toMatch(/See current signals/)
  })
})
