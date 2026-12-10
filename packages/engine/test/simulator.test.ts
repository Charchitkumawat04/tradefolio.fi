import { describe, expect, it } from 'vitest';
import { simulateTrade } from '../src/index.js';
import type { SimulationInput, TradeResult } from '../src/index.js';
import { bar, HOUR, ZERO } from './bars.js';

const decisionBar = bar(0, 99, 101, 98, 100);
const base: SimulationInput = { decisionBar, bars: [], costs: ZERO,
  spec: { direction: 'LONG', slPrice: 90, tpPrice: 120, horizonBars: 2 } };

function closed(bars: SimulationInput['bars'], settings: Partial<SimulationInput> = {}): TradeResult {
  const result = simulateTrade({ ...base, bars, ...settings });
  if (result.status !== 'CLOSED') throw new Error(JSON.stringify(result));
  return result;
}

describe('historical trade execution', () => {
  it('uses the delayed open, includes the entry interval, and ignores the intervening bar', () => {
    const trade = closed([bar(1, 200, 220, 50, 95), bar(2, 105, 121, 100, 110)]);
    // Bought at 105, sold at 120, earned 15; net R = 15 / (105 - 90) = 1.
    expect(trade).toMatchObject({ entryTs: 2 * HOUR, exitTs: 3 * HOUR, entryPrice: 105, exitPrice: 120,
      exitReason: 'TP', grossPnl: 15, fees: 0, netPnl: 15, r: 1 });
  });

  it('supports an explicit zero additional delay without reusing the decision bar', () => {
    expect(closed([decisionBar, bar(1, 100, 121, 99, 110)], { entryDelayBars: 0 }).entryTs).toBe(HOUR);
  });

  it('charges both fees and adverse spread/slippage on the long buy and sell', () => {
    const trade = closed([bar(2, 100, 121, 98, 111)], {
      costs: { feeBpsPerSide: 100, halfSpreadBps: 100, slippageBpsPerSide: 100 }, qty: 2,
    });
    // Buy 100×1.02=102, sell 120×.98=117.6. Gross 31.2; fees 2×(1.02+1.176)=4.392; net 26.808.
    expect(trade.entryPrice).toBeCloseTo(102, 10);
    expect(trade.exitPrice).toBeCloseTo(117.6, 10);
    expect(trade.grossPnl).toBeCloseTo(31.2, 10);
    expect(trade.fees).toBeCloseTo(4.392, 10);
    expect(trade.netPnl).toBeCloseTo(26.808, 10);
    expect(trade.netReturn).toBeCloseTo(117.6 * 0.99 / (102 * 1.01) - 1, 12);
    expect(trade.r).toBeCloseTo(26.808 / 24, 12);
  });

  it('reverses the short price sign and applies adverse friction and both fees', () => {
    const trade = closed([bar(2, 100, 102, 78, 90)], {
      spec: { direction: 'SHORT', slPrice: 110, tpPrice: 80, horizonBars: 2 },
      costs: { feeBpsPerSide: 100, halfSpreadBps: 100, slippageBpsPerSide: 100 }, qty: 2,
    });
    // Sell 100×.98=98, buy 80×1.02=81.6. Gross 32.8; fees 3.592; net 29.208.
    expect(trade.entryPrice).toBeCloseTo(98, 10);
    expect(trade.exitPrice).toBeCloseTo(81.6, 10);
    expect(trade.grossPnl).toBeCloseTo(32.8, 10);
    expect(trade.fees).toBeCloseTo(3.592, 10);
    expect(trade.netPnl).toBeCloseTo(29.208, 10);
  });

  it('keeps normalized return and R independent of research quantity', () => {
    const bars = [bar(2, 100, 121, 98, 111)];
    const single = closed(bars);
    const partial = closed(bars, { qty: 0.125 });
    expect(partial).toMatchObject({ netPnl: 20 / 8, netReturn: single.netReturn, r: single.r });
  });

  it('recomputes percent barriers from the cost-adjusted fill', () => {
    const trade = closed([bar(2, 100, 120, 98, 110), bar(3, 110, 130, 99, 111)], {
      spec: { direction: 'LONG', slPct: 0.1, tpPct: 0.2, horizonBars: 2 },
      costs: { ...ZERO, slippageBpsPerSide: 100 },
    });
    // Entry 101; levels 90.9 and 121.2. 120 is not a TP; 121.2×.99=119.988 exits on the second bar.
    expect(trade.slPrice).toBeCloseTo(90.9, 10);
    expect(trade.tpPrice).toBeCloseTo(121.2, 10);
    expect(trade.exitPrice).toBeCloseTo(119.988, 10);
    expect(trade.exitTs).toBe(4 * HOUR);
  });

  it('takes an adverse gap stop at the open with exit friction before any intrabar target', () => {
    const trade = closed([bar(2, 100, 105, 95, 100), bar(3, 85, 130, 80, 100)], {
      costs: { ...ZERO, slippageBpsPerSide: 100 }, sameBarRule: 'TARGET_FIRST',
    });
    // Stop 90, gap opens at 85; fill 85×.99 = 84.15, not 89.1.
    expect(trade.exitPrice).toBeCloseTo(84.15, 10);
    expect(trade).toMatchObject({ exitReason: 'SL', exitTs: 3 * HOUR });
    expect(trade.netPnl).toBeCloseTo(-16.85, 10);
  });

  it('does not improve a gap target or let a later intrabar stop override it', () => {
    const trade = closed([bar(2, 100, 105, 95, 100), bar(3, 125, 130, 80, 100)], {
      costs: { ...ZERO, slippageBpsPerSide: 100 },
    });
    // Open is 125 but fill is 120×.99=118.8, not 125×.99.
    expect(trade.exitPrice).toBeCloseTo(118.8, 10);
    expect(trade).toMatchObject({ exitReason: 'TP', exitTs: 3 * HOUR });
  });

  it.each([['STOP_FIRST', 'SL', 90], ['TARGET_FIRST', 'TP', 120]] as const)(
    'applies %s to inclusive intrabar ties', (sameBarRule, exitReason, exitPrice) => {
      expect(closed([bar(2, 100, 120, 90, 110)], { sameBarRule })).toMatchObject({ exitReason, exitPrice });
    });

  it('closes on the horizon close and applies exit costs', () => {
    const trade = closed([bar(2, 100, 110, 95, 107), bar(3, 107, 111, 96, 108)], {
      costs: { ...ZERO, slippageBpsPerSide: 100 },
    });
    // Second held close of 108, less 1%, is 106.92. Net move 106.92 − 101 = 5.92.
    expect(trade).toMatchObject({ exitReason: 'TIMEOUT', exitTs: 4 * HOUR });
    expect(trade.netPnl).toBeCloseTo(5.92, 10);
  });

  it('executes a manual close at the next eligible open before the bar range', () => {
    const trade = closed([bar(2, 100, 110, 95, 107), bar(3, 105, 130, 80, 107)], { manualCloseTs: 3 * HOUR });
    expect(trade).toMatchObject({ exitReason: 'MANUAL', exitTs: 3 * HOUR, exitPrice: 105, netPnl: 5 });
  });

  it('does not backfill a manual request made after the bar opened', () => {
    const trade = closed([bar(2, 100, 110, 95, 107), bar(3, 105, 113, 84, 107)], { manualCloseTs: 3 * HOUR + 1 });
    expect(trade).toMatchObject({ exitReason: 'SL', exitPrice: 90, exitTs: 4 * HOUR });
  });

  it('does not replace a missing scheduled entry with a later valid bar', () => {
    expect(simulateTrade({ ...base, bars: [bar(1, 100, 110, 95, 105), bar(3, 100, 110, 95, 105)] }))
      .toEqual({ status: 'NO_FILL', decisionTs: HOUR, scheduledEntryTs: 2 * HOUR,
        resolvedTs: 3 * HOUR, reason: 'MISSING_ENTRY_BAR' });
  });

  it.each([bar(2, 100, 100, 100, 100), bar(2, 100, 110, 95, 105, false)])('skips an unusable entry (%j)', (invalid) => {
    expect(simulateTrade({ ...base, bars: [invalid] })).toMatchObject({ status: 'NO_FILL', reason: 'INVALID_ENTRY_BAR' });
  });

  it('distinguishes end-of-data before entry from end-of-data while open', () => {
    expect(simulateTrade(base)).toMatchObject({ status: 'NO_FILL', resolvedTs: null, reason: 'ENTRY_NOT_OBSERVED' });
    expect(simulateTrade({ ...base, bars: [bar(2, 100, 110, 95, 101)] })).toMatchObject({ status: 'UNRESOLVED', gapPending: false });
    expect(simulateTrade({ ...base, bars: [bar(2, 100, 110, 95, 101), bar(3, 80, 80, 80, 80)] }))
      .toMatchObject({ status: 'UNRESOLVED', gapPending: true, lastObservedCloseTs: 4 * HOUR });
  });

  it('forces a long liquidation at min(recovery open, stop), ignoring a target and timeout', () => {
    const trade = closed([bar(2, 100, 105, 95, 100), bar(3, 100, 130, 20, 80, false), bar(6, 130, 160, 125, 140)]);
    expect(trade).toMatchObject({ exitReason: 'GAP', exitTs: 6 * HOUR, exitPrice: 90, netPnl: -10 });
  });

  it('forces a short liquidation at max(recovery open, stop) after a missing bar', () => {
    const trade = closed([bar(2, 100, 105, 95, 100), bar(5, 120, 160, 70, 140)], {
      spec: { direction: 'SHORT', slPrice: 110, tpPrice: 80, horizonBars: 2 },
    });
    expect(trade).toMatchObject({ exitReason: 'GAP', exitTs: 5 * HOUR, exitPrice: 120, grossPnl: -20 });
  });

  it('rejects impossible barriers at decision and cancels on entry displacement', () => {
    expect(() => simulateTrade({ ...base, spec: { direction: 'LONG', slPrice: 105, tpPrice: 120, horizonBars: 2 } }))
      .toThrow(/bracket/);
    expect(simulateTrade({ ...base, bars: [bar(2, 124, 128, 100, 120)] }))
      .toMatchObject({ status: 'NO_FILL', reason: 'BARRIERS_AT_FILL' });
  });
});
