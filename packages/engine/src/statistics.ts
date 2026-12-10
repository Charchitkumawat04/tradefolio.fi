import type { SimulationResult, TradeResult } from './types.js';
import { checked, finite, HOUR, integer } from './validation.js';

function nextReservation(decisionTs: number, reserveBars: number, intervalSeconds: number): number {
  return checked(BigInt(decisionTs) + BigInt(reserveBars) * BigInt(intervalSeconds), 'reservation end');
}

export function packReservations<Decision extends { readonly decisionTs: number }>(decisions: readonly Decision[],
  reserveBars: number, intervalSeconds = HOUR): Decision[] {
  integer(reserveBars, 1, 'reserveBars');
  integer(intervalSeconds, 1, 'intervalSeconds');
  const selected: Decision[] = [];
  let previous = -1;
  let until = 0;
  for (const decision of decisions) {
    const ts = decision.decisionTs;
    integer(ts, previous + 1, 'decision timestamp (strictly increasing)');
    if (ts >= until) {
      selected.push(decision);
      until = nextReservation(ts, reserveBars, intervalSeconds);
    }
    previous = ts;
  }
  return selected;
}

function sortedQuantile(sorted: readonly number[], probability: number): number | null {
  if (sorted.length === 0) return null;
  const index = (sorted.length - 1) * probability;
  const lower = Math.floor(index);
  const weight = index - lower;
  return sorted[lower]! * (1 - weight) + sorted[Math.ceil(index)]! * weight;
}

export function quantile(values: readonly number[], probability: number): number | null {
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) throw new RangeError('invalid probability');
  return sortedQuantile(values.map((value) => finite(value, 'quantile value')).sort((left, right) => left - right), probability);
}

function counts(results: readonly SimulationResult[]) {
  const tally = { n: results.length, tp: 0, sl: 0, timeout: 0, manual: 0, gap: 0, noFill: 0, unresolved: 0 };
  for (const result of results) {
    if (result.status === 'NO_FILL') tally.noFill++;
    else if (result.status === 'UNRESOLVED') tally.unresolved++;
    else {
      switch (result.exitReason) {
        case 'TP': tally.tp++; break;
        case 'SL': tally.sl++; break;
        case 'TIMEOUT': tally.timeout++; break;
        case 'MANUAL': tally.manual++; break;
        case 'GAP': tally.gap++; break;
      }
    }
  }
  const fraction = (count: number) => tally.n === 0 ? null : count / tally.n;
  return { ...tally, tpFirstFraction: fraction(tally.tp), slFirstFraction: fraction(tally.sl),
    timeoutFraction: fraction(tally.timeout), fillCoverage: fraction(tally.n - tally.noFill),
    closedCoverage: fraction(tally.n - tally.noFill - tally.unresolved) };
}

export interface StatisticsOptions {
  readonly reserveBars?: number;
  readonly intervalSeconds?: number;
  readonly allocationFraction?: number;
  readonly profitFactorBasis?: 'NET_RETURN' | 'NET_PNL';
}

export function summarizeOutcomes(results: readonly SimulationResult[], options: StatisticsOptions = {}) {
  const { reserveBars, intervalSeconds = HOUR, allocationFraction = 1, profitFactorBasis = 'NET_RETURN' } = options;
  integer(intervalSeconds, 1, 'intervalSeconds');
  if (reserveBars !== undefined) integer(reserveBars, 1, 'reserveBars');
  if (!(allocationFraction > 0 && allocationFraction <= 1)) throw new RangeError('allocationFraction must be in (0, 1]');
  if (profitFactorBasis !== 'NET_RETURN' && profitFactorBasis !== 'NET_PNL') throw new RangeError('invalid profitFactorBasis');
  let previous = -1;
  let until = 0;
  const selected: SimulationResult[] = [];
  for (const result of results) {
    integer(result.decisionTs, previous + 1, 'decision timestamp (strictly increasing)');
    previous = result.decisionTs;
    if (result.status !== 'NO_FILL') integer(result.entryTs, result.decisionTs, 'entry timestamp');
    if (result.status === 'CLOSED') {
      integer(result.exitTs, result.entryTs, 'exit timestamp');
      finite(result.r, 'net R');
      finite(result.netReturn, 'net return');
      finite(result.netPnl, 'net P&L');
    }
    if (result.decisionTs < until) continue;
    selected.push(result);
    until = reserveBars === undefined ? result.decisionTs : nextReservation(result.decisionTs, reserveBars, intervalSeconds);
    if (result.status === 'UNRESOLVED') until = Infinity;
    else if (result.status === 'CLOSED') until = Math.max(until, result.exitTs);
    else if (result.resolvedTs !== null) {
      integer(result.resolvedTs, result.scheduledEntryTs, 'no-fill resolution');
      until = Math.max(until, result.resolvedTs);
    } else until = Infinity;
  }
  const closed = selected.filter((result): result is TradeResult => result.status === 'CLOSED');
  let rSum = 0;
  let rPeak = 0;
  let drawdownR = 0;
  let gains = 0;
  let losses = 0;
  let equity = 1;
  let equityPeak = 1;
  let drawdownFraction = 0;
  const equityPath = [equity];
  for (const trade of closed) {
    rSum = finite(rSum + trade.r, 'cumulative R');
    rPeak = Math.max(rPeak, rSum);
    drawdownR = Math.max(drawdownR, finite(rPeak - rSum, 'drawdown R'));
    const profit = profitFactorBasis === 'NET_RETURN' ? trade.netReturn : trade.netPnl;
    if (profit > 0) gains = finite(gains + profit, 'positive profit sum');
    else losses = finite(losses - profit, 'negative profit sum');
    equity = finite(equity * Math.max(0, 1 + allocationFraction * trade.netReturn), 'equity');
    equityPeak = Math.max(equityPeak, equity);
    drawdownFraction = Math.max(drawdownFraction, (equityPeak - equity) / equityPeak);
    equityPath.push(equity);
  }
  const values = closed.map((trade) => trade.r).sort((left, right) => left - right);
  return {
    raw: counts(results), nonOverlapping: counts(selected),
    selectedDecisionTs: selected.map((result) => result.decisionTs),
    closedCount: closed.length,
    netExpectancyR: closed.length === 0 ? null : rSum / closed.length,
    medianR: sortedQuantile(values, 0.5), worstR: values[0] ?? null,
    profitFactor: losses === 0 ? null : finite(gains / losses, 'profit factor'),
    maxDrawdownR: closed.length === 0 ? null : drawdownR,
    maxDrawdownFraction: closed.length === 0 ? null : drawdownFraction,
    equityPath,
  };
}

export interface BootstrapOptions {
  readonly blockLength: number;
  readonly replicates: number;
  readonly seed: number;
  readonly confidenceLevel?: number;
}

export interface AlignedSeries {
  readonly returns: readonly number[];
  readonly counts: readonly number[];
}

export interface BootstrapEstimate {
  readonly point: number | null;
  readonly lo: number | null;
  readonly hi: number | null;
  readonly validReplicates: number;
  readonly draws: readonly (number | null)[];
}

export function mulberry32(seed: number): () => number {
  integer(seed, 0, 'seed');
  if (seed > 0xffff_ffff) throw new RangeError('seed must be unsigned 32-bit');
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

function bootstrap(series: readonly AlignedSeries[], options: BootstrapOptions, circular: boolean): BootstrapEstimate[] {
  const { replicates, seed, blockLength, confidenceLevel = 0.95 } = options;
  const length = series[0]?.returns.length ?? 0;
  integer(blockLength, 1, 'blockLength');
  integer(replicates, 1, 'replicates');
  if (length > 0 && blockLength > length) throw new RangeError('blockLength cannot exceed series length');
  if (!(confidenceLevel > 0 && confidenceLevel < 1)) throw new RangeError('invalid confidenceLevel');
  const rng = mulberry32(seed);
  const prefix = series.map(({ returns, counts: occurrences }) => {
    if (returns.length !== length || occurrences.length !== length) throw new RangeError('series must share one grid');
    const returnsPrefix = [0];
    const countsPrefix = [0];
    for (let index = 0; index < length; index++) {
      const value = finite(returns[index]!, 'hourly return sum');
      const count = occurrences[index]!;
      integer(count, 0, 'hourly count');
      if (count === 0 && value !== 0) throw new RangeError('zero count requires zero return sum');
      returnsPrefix.push(finite(returnsPrefix[index]! + value, 'prefix return sum'));
      const nextCount = countsPrefix[index]! + count;
      integer(nextCount, 0, 'prefix count');
      countsPrefix.push(nextCount);
    }
    return { returnsPrefix, countsPrefix, draws: [] as (number | null)[] };
  });
  const choices = circular ? length : length - blockLength + 1;
  const rangeSum = (values: readonly number[], start: number, end: number) => end <= length
    ? values[end]! - values[start]! : (values[length]! - values[start]!) + values[end - length]!;

  for (let sample = 0; sample < replicates && length > 0; sample++) {
    const numerators = prefix.map(() => 0);
    const denominators = prefix.map(() => 0);
    for (let offset = 0; offset < length; offset += blockLength) {
      const start = Math.floor(rng() * choices);
      const end = start + Math.min(blockLength, length - offset);
      for (const [index, sums] of prefix.entries()) {
        numerators[index] = finite(numerators[index]! + rangeSum(sums.returnsPrefix, start, end), 'resampled return sum');
        const count = denominators[index]! + rangeSum(sums.countsPrefix, start, end);
        integer(count, 0, 'resampled count');
        denominators[index] = count;
      }
    }
    for (const [index, sums] of prefix.entries()) {
      sums.draws.push(denominators[index] === 0 ? null : numerators[index]! / denominators[index]!);
    }
  }
  const tail = (1 - confidenceLevel) / 2;
  return prefix.map(({ returnsPrefix, countsPrefix, draws }) => {
    const sorted = draws.filter((draw): draw is number => draw !== null).sort((left, right) => left - right);
    return { point: countsPrefix[length] === 0 ? null : returnsPrefix[length]! / countsPrefix[length]!,
      lo: sortedQuantile(sorted, tail), hi: sortedQuantile(sorted, 1 - tail), validReplicates: sorted.length, draws };
  });
}

export function movingBlockBootstrap(values: readonly number[], options: BootstrapOptions): BootstrapEstimate {
  return bootstrap([{ returns: values, counts: Array.from({ length: values.length }, () => 1) }], options, false)[0]!;
}

export function circularBlockBootstrap(series: readonly AlignedSeries[], options: BootstrapOptions): BootstrapEstimate[] {
  return bootstrap(series, options, true);
}
