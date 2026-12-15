import { describe, expect, it } from 'vitest'

import type { Order } from '@/features/data/api'

import {
  barPosition,
  dayLabel,
  dayTotalText,
  groupByDay,
  howLine,
  filledPositionMicro,
  journeyFigures,
  NOT_AVAILABLE,
  leverageOf,
  ringFractions,
  ringSums,
  ringText,
  sideLine,
  summaryCards,
  tradeCard,
} from './trade-summary'

const T0 = Date.UTC(2026, 11, 15, 14, 0) / 1000 // Tue 15 Dec 2026 14:00 UTC
const H = 3600
let n = 0

function order(over: Partial<Order> & Record<string, unknown> = {}): Order {
  n += 1
  return {
    created_ts: T0,
    direction: 'LONG',
    fees_micro_usd: 1_000_000,
    horizon_bars: 24,
    id: `o${n}`,
    market_id: 'SOL-USD',
    notional_micro_usd: 500_000_000,
    sl_price: 90_000_000,
    status: 'CLOSED',
    tp_price: 110_000_000,
    ...over,
  } as Order
}

describe('ring sums', () => {
  it('adds winning and losing closed trades separately; open, pending and cancelled are left out', () => {
    const s = ringSums([
      order({ pnl_micro_usd: 12_300_000 }),
      order({ pnl_micro_usd: 7_700_000 }),
      order({ pnl_micro_usd: -5_000_000 }),
      order({ pnl_micro_usd: -15_000_000 }),
      order({ pnl_micro_usd: 0 }),
      order({ pnl_micro_usd: 99_000_000, status: 'OPEN' }),
      order({ pnl_micro_usd: null, status: 'PENDING' }),
      order({ pnl_micro_usd: -1_000_000, status: 'CANCELLED' }),
      order({ pnl_micro_usd: null }), // closed without a result: not counted
    ])
    expect(s).toEqual({
      closed: 5,
      largestLossMicro: -15_000_000,
      lossesMicro: 20_000_000,
      lost: 2,
      netMicro: 0,
      winsMicro: 20_000_000,
      won: 2,
    })
    expect(ringFractions(s)).toEqual({ loss: 0.5, win: 0.5 })
  })

  it('no closed trades: an empty grey ring and "No closed paper trades yet."', () => {
    const s = ringSums([order({ status: 'OPEN' })])
    expect(s.closed).toBe(0)
    expect(ringFractions(s)).toEqual({ loss: 0, win: 0 })
    const t = ringText(s, 2)
    expect(t.empty).toBe('No closed paper trades yet.')
    expect(t.label).toBe('Net paper result')
    expect(t.journey).toBe('Journey 2')
  })

  it('the centre carries its sign, and the words say paper', () => {
    expect(ringText(ringSums([order({ pnl_micro_usd: 4_000_000 })]), 1).value).toBe('+$4.00')
    const down = ringText(ringSums([order({ pnl_micro_usd: -4_000_000 })]), 1)
    expect(down.value).toBe('−$4.00')
    expect(down.a11y).toContain('paper')
    expect(ringFractions(ringSums([order({ pnl_micro_usd: -4_000_000 })]))).toEqual({ loss: 1, win: 0 })
  })

  it('the four figures: balance, closed (won · lost), largest loss, fees, each with + or −', () => {
    const s = ringSums([order({ pnl_micro_usd: 3_000_000 }), order({ pnl_micro_usd: -2_500_000 })])
    const c = summaryCards(s, { equityMicro: 10_500_000_000, feesMicro: 1_200_000, startMicro: 10_000_000_000 })
    expect(c.map((x) => x.label)).toEqual(['Paper balance', 'Closed trades', 'Largest loss', 'Fees paid'])
    expect(c[0]).toMatchObject({ sub: '+$500.00 since the $10,000 start', value: '$10,500.00' })
    expect(c[1]).toMatchObject({ sub: '1 won · 1 lost', value: '2' })
    expect(c[2]!.value).toBe('−$2.50')
    expect(c[3]!.value).toBe('−$1.20')
  })
})

describe('trade cards', () => {
  it('side and leverage come from the API when present, else long 1×', () => {
    expect(sideLine(order())).toBe('Long 1×')
    expect(sideLine(order({ direction: 'SHORT' }))).toBe('Short 1×')
    expect(sideLine(order({ leverage: 3, side: 'short' }))).toBe('Short 3×')
    // T-PD-30 (QAS finding 3): every valid leverage up to 125× shows as itself; 1× only when missing.
    expect(leverageOf(order({ leverage: 50 }))).toBe(50)
    expect(sideLine(order({ leverage: 125, side: 'short' }))).toBe('Short 125×')
    expect(leverageOf(order({ leverage: 2.5 }))).toBeNull()
    expect(sideLine(order({ leverage: 126, side: 'short' }))).toBe('Short')
    expect(filledPositionMicro({ entry_price: 100_000_000, qty_nano: 111_111_111_111 })).toBe(11_111_111_111)
    expect(filledPositionMicro({ entry_price: null, qty_nano: null })).toBeNull()
  })

  it('a closed winner: prices, UTC range, signed result and %, how it closed, where the exit sat', () => {
    const c = tradeCard(
      order({
        entry_price: 100_000_000,
        entry_ts: T0,
        exit_price: 110_000_000,
        exit_reason: 'TP',
        exit_ts: T0 + 4 * H,
        pnl_micro_usd: 48_000_000,
      }),
    )
    expect(c.prices).toBe('$100.00 → $110.00')
    expect(c.time).toBe('14:00 → 18:00 UTC')
    expect(c.result).toBe('+$48.00')
    expect(c.resultPct).toBe('+9.60%')
    expect(c.tone).toBe('up')
    expect(c.how).toBe('Target hit')
    expect(c.bar).toEqual({ at: 1, kind: 'exit' })
  })

  it('open and pending cards have no result; pending says Pending', () => {
    const open = tradeCard(order({ entry_price: 95_000_000, entry_ts: T0, status: 'OPEN' }))
    expect(open.prices).toBe('$95.00 → Open')
    expect(open.result).toBeNull()
    expect(open.bar).toEqual({ at: 0.25, kind: 'entry' })
    const pending = tradeCard(order({ status: 'PENDING' }))
    expect(pending.prices).toBe('Pending')
    expect(pending.time).toBe('Placed 14:00 UTC')
    expect(pending.bar).toBeNull()
    expect(open.headline).toBe('Open')
    expect(pending.headline).toBe('Pending')
    expect(tradeCard(order({ status: 'CANCELLED' })).headline).toBe('Cancelled')
  })

  it('how it closed: target, stop, time limit, liquidated, by hand, cancelled', () => {
    expect(howLine(order({ exit_reason: 'TP' }))).toBe('Target hit')
    expect(howLine(order({ exit_reason: 'SL' }))).toBe('Stop hit')
    expect(howLine(order({ exit_reason: 'TIMEOUT' }))).toBe('Time limit')
    expect(howLine(order({ exit_reason: 'liquidated' as never }))).toBe('Liquidated')
    expect(howLine(order({ exit_reason: 'LIQUIDATED' as never }))).toBe('Liquidated')
    expect(howLine(order({ exit_reason: 'MANUAL' }))).toBe('Closed by hand')
    expect(howLine(order({ status: 'CANCELLED' }))).toBe('Cancelled')
  })

  it('the bar works for a short (stop above, target below) and clamps past the levels', () => {
    expect(barPosition(95, 110, 90)).toBe(0.75)
    expect(barPosition(120, 110, 90)).toBe(0)
    expect(barPosition(80, 110, 90)).toBe(1)
    expect(barPosition(100, 100, 100)).toBeNull()
  })

  it('a loser is tone down with a minus sign (colour is never the only signal)', () => {
    const c = tradeCard(order({ entry_price: 100_000_000, exit_price: 90_000_000, exit_reason: 'SL', pnl_micro_usd: -51_000_000 }))
    expect(c.result).toBe('−$51.00')
    expect(c.resultPct).toBe('−10.20%')
    expect(c.tone).toBe('down')
    expect(c.a11y).toContain('paper result −$51.00')
  })
})

describe('grouping by UTC day', () => {
  it('newest first, one group per UTC day, each with its closed total', () => {
    const groups = groupByDay(
      [
        order({ created_ts: T0 - 30 * H, pnl_micro_usd: -2_000_000 }), // Mon 14 Dec 08:00
        order({ created_ts: T0 + 9 * H + 59 * 60, pnl_micro_usd: 5_000_000 }), // Tue 23:59
        order({ created_ts: T0 + 10 * H, pnl_micro_usd: null, status: 'PENDING' }), // Wed 00:00
        order({ created_ts: T0, pnl_micro_usd: 1_000_000 }), // Tue 14:00
        order({ created_ts: T0 - 4 * 86_400, pnl_micro_usd: null, status: 'OPEN' }), // Fri 11 Dec
      ],
      T0 + 10 * H + 60,
    )
    expect(groups.map((g) => [g.label, g.orders.length, g.totalMicro])).toEqual([
      ['Today', 1, null],
      ['Yesterday', 2, 6_000_000],
      ['Mon, 14 Dec', 1, -2_000_000],
      ['Fri, 11 Dec', 1, null],
    ])
    expect(groups[1]!.orders[0]!.created_ts).toBeGreaterThan(groups[1]!.orders[1]!.created_ts)
    expect(dayTotalText(groups[1]!)).toBe('+$6.00 paper')
    expect(dayTotalText(groups[2]!)).toBe('−$2.00 paper')
    expect(dayTotalText(groups[0]!)).toBeNull()
  })

  it('labels other days with weekday, date and month in UTC', () => {
    expect(dayLabel(Date.UTC(2026, 10, 3) / 1000, T0)).toBe('Tue, 3 Nov')
  })
})

describe('T-PD-30 (QAS finding 5): the journey figures come from journey_stats', () => {
  const M = 1_000_000
  const stats = {
    fees_micro_usd: 3 * M,
    largest_loss_micro_usd: -200 * M,
    losses: 1,
    losses_micro_usd: 200 * M,
    realized_pnl_micro_usd: -100 * M,
    wins: 100,
    wins_micro_usd: 100 * M,
  }
  it('a $200 loss then 100 $1 wins reads −$100, whatever orders the page holds', () => {
    const f = journeyFigures(stats)!
    expect(ringText(f, 1).value).toBe('−$100.00')
    expect(f).toMatchObject({ closed: 101, largestLossMicro: -200 * M, lost: 1, won: 100 })
    const cards = summaryCards(f, { equityMicro: 900 * M, feesMicro: f.feesMicro, startMicro: 1000 * M })
    expect(cards.map((c) => c.value)).toEqual(['$900.00', '101', '−$200.00', '−$3.00'])
  })
  it('absent or unreadable: "—", never a partial sum', () => {
    expect(journeyFigures(undefined)).toBeNull()
    expect(journeyFigures({ ...stats, wins: 'x' })).toBeNull()
    expect(ringText(null, 2).value).toBe(NOT_AVAILABLE)
    const cards = summaryCards(null, { equityMicro: 900 * M, feesMicro: null, startMicro: 1000 * M })
    expect(cards.slice(1).map((c) => c.value)).toEqual(['—', '—', '—'])
    expect(cards[0]!.value).toBe('$900.00')
  })
})
