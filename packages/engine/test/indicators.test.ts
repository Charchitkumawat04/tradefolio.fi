import { describe, expect, it } from 'vitest';
import { atr, ema, highestHigh, lowestLow, percentRank, realizedVolatility, rsi, sma, trueRange } from '../src/index.js';
import { bar } from './bars.js';

const bars = [bar(0, 10, 12, 8, 10, true, 3), bar(1, 11, 14, 9, 12, true, 2),
  bar(2, 12, 14, 9, 11, true, 2), bar(3, 11, 17, 10, 15, true, null)];

describe('causal indicators', () => {
  it('uses trailing SMA, seeded EMA and rolling highs and lows', () => {
    // SMA pairs (10+12)/2, (12+11)/2, (11+15)/2; EMA alpha 2/3 from seed 11.
    expect(sma(bars, 2)).toEqual([null, 11, 11.5, 13]);
    expect(ema(bars, 2).slice(0, 3)).toEqual([null, 11, 11]);
    expect(ema(bars, 2)[3]).toBeCloseTo(11 + (2 / 3) * 4, 12);
    expect(highestHigh(bars, 2)).toEqual([null, 14, 14, 17]);
    expect(lowestLow(bars, 2)).toEqual([null, 8, 9, 9]);
  });

  it('computes Wilder RSI from independently accumulated gains and losses', () => {
    // Seed average gain 1 and loss 0.5; +4 updates to (1+4)/2 and (0.5+0)/2.
    expect(rsi(bars, 2).slice(0, 2)).toEqual([null, null]);
    expect(rsi(bars, 2)[2]).toBeCloseTo(100 * 1 / 1.5, 12);
    expect(rsi(bars, 2)[3]).toBeCloseTo(100 * 2.5 / 2.75, 12);
    const equalCloses = [bar(0, 10, 11, 9, 10), bar(1, 10, 12, 9, 10)];
    expect(rsi(equalCloses, 1)).toEqual([null, 50]);
  });

  it('uses true range with close gaps within a continuous run and seeds ATR with the mean', () => {
    // Last bar has H−L=7, H−prior C=6, prior C−L=1. Wilder ATR2 = 4.5, 4.75, 5.875.
    expect(trueRange(bars)).toEqual([4, 5, 5, 7]);
    expect(atr(bars, 2)).toEqual([null, 4.5, 4.75, 5.875]);
    expect(trueRange([bars[0]!, bar(1, 20, 21, 19, 20)])).toEqual([4, 11]);
  });

  it('computes sample volatility of log returns, with both closes inside the window', () => {
    // For 2 returns, sample standard deviation is |r1−r2|/sqrt(2).
    expect(realizedVolatility(bars, 3).slice(0, 2)).toEqual([null, null]);
    expect(realizedVolatility(bars, 3)[2]).toBeCloseTo(Math.abs(Math.log(12 / 10) - Math.log(11 / 12)) / Math.SQRT2, 12);
    expect(realizedVolatility(bars, 3)[3]).toBeCloseTo(Math.abs(Math.log(11 / 12) - Math.log(15 / 11)) / Math.SQRT2, 12);
  });

  it('uses midrank among prior values and does not impute missing volume', () => {
    // Current volume 2 has one equal out of two priors, rank 0.5/2 = 0.25.
    expect(percentRank(bars, 3, 'v')).toEqual([null, null, 0.25, null]);
    expect(percentRank(bars, 3)).toEqual([null, null, 0.5, 1]);
  });

  it('resets state and warm-up on missing, flagged or flat candles', () => {
    const interrupted = [bars[0]!, bars[1]!, bar(3, 30, 35, 29, 32), bar(4, 31, 36, 30, 34),
      bar(5, 0, 0, 0, 0, false), bar(6, 50, 55, 49, 51), bar(7, 51, 51, 51, 51), bar(8, 60, 65, 59, 61)];
    expect(sma(interrupted, 2)).toEqual([null, 11, null, 33, null, null, null, null]);
    expect(ema(interrupted, 2)).toEqual([null, 11, null, 33, null, null, null, null]);
    expect(trueRange(interrupted)).toEqual([4, 5, 6, 6, null, 6, null, 6]);
    expect(atr(interrupted, 2)).toEqual([null, 4.5, null, 6, null, null, null, null]);
    expect(rsi(interrupted, 2)).toEqual(Array.from({ length: interrupted.length }, () => null));
  });

  it('has prefix-invariant features and rejects out-of-order bars', () => {
    const prefix = bars.slice(0, 3);
    for (const calculate of [sma, ema, atr, rsi, highestHigh, lowestLow, realizedVolatility, percentRank]) {
      expect(calculate(bars, 3).slice(0, 3)).toEqual(calculate(prefix, 3));
    }
    expect(() => sma([bars[1]!, bars[0]!], 2)).toThrow(/strictly increasing/);
    expect(() => sma([bars[0]!, bars[0]!], 2)).toThrow(/duplicate/);
  });
});
