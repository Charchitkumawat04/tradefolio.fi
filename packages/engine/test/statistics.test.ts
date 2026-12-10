import { describe, expect, it } from 'vitest';
import { circularBlockBootstrap, movingBlockBootstrap, mulberry32, packReservations, quantile, summarizeOutcomes } from '../src/index.js';
import type { SimulationResult, TradeResult } from '../src/index.js';

function closed(decisionTs: number, exitTs: number, exitReason: TradeResult['exitReason'], r: number, netReturn: number): TradeResult {
  return { status: 'CLOSED', decisionTs, entryTs: decisionTs, entryPrice: 100, slPrice: 90, tpPrice: 120,
    exitTs, exitReason, exitPrice: 100 + r * 10, grossPnl: r * 10, fees: 0, netPnl: r * 10, r, netReturn };
}

const options = { blockLength: 2, replicates: 6, seed: 1, confidenceLevel: 0.8 };

describe('strategy-independent statistics', () => {
  it('greedily packs chronological reservations and permits the exact end boundary', () => {
    const decisions = [0, 1, 3, 5, 6, 7].map((decisionTs) => ({ decisionTs }));
    expect(packReservations(decisions, 3, 1).map(({ decisionTs }) => decisionTs)).toEqual([0, 3, 6]);
    expect(() => packReservations([...decisions].reverse(), 3, 1)).toThrow(/strictly increasing/);
  });

  it('keeps raw and sequential outcomes separate and computes a closed equity path', () => {
    const results: SimulationResult[] = [closed(0, 2, 'TP', 2, 0.2), closed(1, 3, 'SL', -1, -0.1),
      closed(2, 3, 'SL', -1, -0.1), closed(3, 4, 'TIMEOUT', 0, 0),
      { status: 'NO_FILL', decisionTs: 4, scheduledEntryTs: 5, resolvedTs: 5, reason: 'MISSING_ENTRY_BAR' },
      { status: 'UNRESOLVED', decisionTs: 6, entryTs: 6, entryPrice: 100, slPrice: 90, tpPrice: 120,
        lastObservedCloseTs: 7, gapPending: true }, closed(7, 8, 'GAP', -3, -0.3)];
    const report = summarizeOutcomes(results);
    // Selected R values are [2, -1, 0]; net expectancy 1/3, median 0, PF 20/10 and max drawdown 1 R.
    expect(report.raw).toMatchObject({ n: 7, tp: 1, sl: 2, timeout: 1, noFill: 1, unresolved: 1, gap: 1 });
    expect(report.nonOverlapping).toMatchObject({ n: 5, tp: 1, sl: 1, timeout: 1, noFill: 1, unresolved: 1, gap: 0 });
    expect(report.selectedDecisionTs).toEqual([0, 2, 3, 4, 6]);
    expect(report).toMatchObject({ netExpectancyR: 1 / 3, medianR: 0, worstR: -1, profitFactor: 2, maxDrawdownR: 1 });
    // Equity 1 → 1.2 → 1.08 → unchanged; (1.2−1.08)/1.2 = 0.1.
    expect(report.equityPath).toEqual([1, 1.2, 1.08, 1.08]);
    expect(report.maxDrawdownFraction).toBeCloseTo(0.1, 12);
    expect(summarizeOutcomes(results, { reserveBars: 3, intervalSeconds: 1 }).selectedDecisionTs).toEqual([0, 3, 6]);
  });

  it('reports unavailable empty statistics instead of manufacturing a zero expectancy', () => {
    expect(summarizeOutcomes([])).toMatchObject({ netExpectancyR: null, medianR: null, worstR: null,
      profitFactor: null, maxDrawdownR: null, maxDrawdownFraction: null, equityPath: [1] });
    expect(movingBlockBootstrap([], options)).toEqual({ point: null, lo: null, hi: null, validReplicates: 0, draws: [] });
  });

  it('defaults to normalized profit factor and absorbs insolvency in the equity path', () => {
    const results = [closed(0, 1, 'TP', 2, 0.5), closed(1, 2, 'GAP', -1, -1.5), closed(2, 3, 'TP', 1, 0.25)];
    // Return PF (.5+.25)/1.5 = .5; amount PF (20+10)/10 = 3. Equity 1→1.5→0→0.
    expect(summarizeOutcomes(results)).toMatchObject({ profitFactor: 0.5, equityPath: [1, 1.5, 0, 0], maxDrawdownFraction: 1 });
    expect(summarizeOutcomes(results, { profitFactorBasis: 'NET_PNL' }).profitFactor).toBe(3);
  });

  it('interpolates at (n−1)×p', () => {
    // [1,3,9] with p=.75 indexes 1.5, halfway from 3 to 9.
    expect(quantile([9, 1, 3], 0.75)).toBe(6);
    expect(quantile([], 0.5)).toBeNull();
    expect(() => quantile([Infinity], 0.5)).toThrow(/finite/);
  });

  it('matches portable Mulberry32 words and gives reproducible moving blocks', () => {
    const rng = mulberry32(1);
    expect([rng(), rng(), rng(), rng()].map((u) => u * 2 ** 32)).toEqual([2693262067, 11749833, 2265367787, 4213581821]);
    const first = movingBlockBootstrap([1, 3, 9], options);
    // With two eligible starts the first draws are [1,0,1,1]; the second block of each replicate is cut to one value.
    expect(first.draws.slice(0, 2)).toEqual([13 / 3, 5]);
    expect(first).toEqual(movingBlockBootstrap([1, 3, 9], options));
    expect(first.draws).not.toEqual(movingBlockBootstrap([1, 3, 9], { ...options, seed: 2 }).draws);
  });

  it('shares circular block starts across aligned series, wrapping at the end and using sums over counts', () => {
    const [base, scaled] = circularBlockBootstrap([
      { returns: [0, 4, 9], counts: [0, 2, 1] }, { returns: [0, 12, 27], counts: [0, 2, 1] },
    ], options);
    // First starts [1,0] ⇒ indices [1,2,0], ratio 13/3. Next starts [1,2] ⇒ [1,2,2], ratio 22/4.
    expect(base?.point).toBe(13 / 3);
    expect(base?.draws.slice(0, 2)).toEqual([13 / 3, 22 / 4]);
    expect(scaled?.draws).toEqual(base?.draws.map((value) => value === null ? null : value * 3));
    const [wrapped] = circularBlockBootstrap([{ returns: [2, 3, 5], counts: [1, 1, 1] }], { ...options, seed: 2 });
    // Seed 2 first starts [2,0]; the first circular block [2,0] wraps so the sampled mean is (5+2+2)/3.
    expect(wrapped?.draws[0]).toBe(3);
  });

  it('preserves zero-count replicates as null and validates alignment and seed bounds', () => {
    const [sparse] = circularBlockBootstrap([{ returns: [0, 0, 5], counts: [0, 0, 1] }], { ...options, blockLength: 1 });
    expect(sparse?.draws.slice(0, 2)).toEqual([null, 5]);
    expect(sparse).toMatchObject({ point: 5, lo: 5, hi: 5 });
    const [allEmpty] = circularBlockBootstrap([{ returns: [0, 0], counts: [0, 0] }], options);
    expect(allEmpty).toMatchObject({ point: null, lo: null, hi: null, validReplicates: 0 });
    expect(() => circularBlockBootstrap([{ returns: [1, 2], counts: [1] }], options)).toThrow(/share one grid/);
    expect(() => mulberry32(2 ** 32)).toThrow(/32-bit/);
  });
});
