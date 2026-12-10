import { mulberry32, quantile } from '../../packages/engine/dist/index.js';
import type { AlignedSeries, TradeResult } from '../../packages/engine/dist/index.js';
import { BLOCKS, BONFERRONI, costs, DELAY, HOUR, MIN_DRAWS, RANDOM_SCHEDULES, REPLICATES, SCENARIOS, SEED } from './policy.ts';
import type { Rule } from './policy.ts';
import { buyAndHold, contiguous, holdingHours, mean, opportunities, roundTrip, simulate } from './simulation.ts';
import type { Dataset } from './simulation.ts';

const series = (length: number) => ({ returns: Array<number>(length).fill(0), counts: Array<number>(length).fill(0) });
const finiteDifference = (left: number | null, right: number | null) => left === null || right === null ? null : left - right;
const positive = (value: number | null) => value !== null && value > 0;

function aligned(data: Dataset, trades: readonly TradeResult[]): AlignedSeries {
  const output = series(data.bars.length);
  for (const trade of trades) {
    const index = (trade.decisionTs - data.fold.from) / HOUR;
    output.returns[index] = trade.netReturn;
    output.counts[index] = 1;
  }
  return output;
}

function sample<T>(values: readonly T[], count: number, rng: () => number): T[] {
  const copy = [...values];
  for (let index = 0; index < count; index++) {
    const picked = index + Math.floor(rng() * (copy.length - index));
    [copy[index], copy[picked]] = [copy[picked]!, copy[index]!];
  }
  return copy.slice(0, count);
}

function randomControl(data: Dataset, rule: Rule, trades: readonly TradeResult[], rng: () => number) {
  const grid = opportunities(data, rule.window);
  const durations = trades.map(holdingHours);
  const exposureHours = durations.reduce((total, duration) => total + duration, 0);
  const model = costs(1);
  if (!trades.length || grid.length < trades.length) return { grid: grid.length, reason: 'TOO_FEW_MATCHABLE_SLOTS' } as const;
  const output = series(data.bars.length);
  let total = 0;
  for (let schedule = 0; schedule < RANDOM_SCHEDULES; schedule++) {
    const starts = sample(grid, trades.length, rng).sort((left, right) => left - right);
    const holding = sample(durations, durations.length, rng);
    for (const [index, slot] of starts.entries()) {
      const entry = slot + DELAY + 1;
      const exit = entry + holding[index]! - 1;
      const nextEntry = starts[index + 1] === undefined ? Infinity : starts[index + 1]! + DELAY + 1;
      if (exit >= nextEntry || !contiguous(data, entry, exit)) {
        return { grid: grid.length, reason: 'SAMPLED_HOLDING_LENGTH_CANNOT_BE_MATCHED', failedSchedule: schedule + 1 } as const;
      }
      const value = roundTrip(data.bars[entry]!.o, data.bars[exit]!.c, model);
      output.returns[slot]! += value;
      output.counts[slot]!++;
      total += value;
    }
  }
  return { output, point: total / (RANDOM_SCHEDULES * trades.length), grid: grid.length, schedules: RANDOM_SCHEDULES,
    countPerSchedule: trades.length, exposureHours, reason: null } as const;
}

export function circularDraws(inputs: readonly AlignedSeries[], block: number, draws: number, rng: () => number) {
  const length = inputs[0]?.counts.length ?? 0;
  if (!Number.isInteger(block) || block < 1 || block > length || inputs.some(input =>
    input.counts.length !== length || input.returns.length !== length)) throw new Error('Invalid aligned bootstrap grid');
  const sums = (values: readonly number[]) => values.reduce((prefix, value) => {
    prefix.push(prefix.at(-1)! + value);
    return prefix;
  }, [0]);
  const prefixes = inputs.map(input => ({ returns: sums(input.returns), counts: sums(input.counts), draws: [] as (number | null)[] }));
  const range = (prefix: readonly number[], start: number, size: number) => start + size <= length
    ? prefix[start + size]! - prefix[start]! : (prefix[length]! - prefix[start]!) + prefix[start + size - length]!;
  for (let replicate = 0; replicate < draws; replicate++) {
    const values = inputs.map(() => 0);
    const counts = inputs.map(() => 0);
    for (let offset = 0; offset < length; offset += block) {
      const start = Math.floor(rng() * length);
      const size = Math.min(block, length - offset);
      for (const [index, prefix] of prefixes.entries()) {
        values[index]! += range(prefix.returns, start, size);
        counts[index]! += range(prefix.counts, start, size);
      }
    }
    for (const [index, prefix] of prefixes.entries()) prefix.draws.push(counts[index] ? values[index]! / counts[index]! : null);
  }
  return prefixes.map(prefix => prefix.draws);
}

function interval(draws: readonly (number | null)[], point: number | null) {
  const usable = draws.filter((draw): draw is number => draw !== null);
  return { point, lo: quantile(usable, 0.025), hi: quantile(usable, 0.975),
    adjustedLower: quantile(usable, BONFERRONI), validDraws: usable.length };
}

function bootstrap(data: Dataset, candidate: ReturnType<typeof simulate>, trend: ReturnType<typeof simulate>,
  random: ReturnType<typeof randomControl>, rng: () => number) {
  const inputs = [aligned(data, candidate.trades), aligned(data, trend.trades),
    random.reason === null ? random.output : series(data.bars.length)];
  const estimates = [candidate.summary.meanReturn, trend.summary.meanReturn, random.reason === null ? random.point : null] as const;
  return BLOCKS.map(blockHours => {
    const [base, trendDraws, randomDraws] = circularDraws(inputs, blockHours, REPLICATES, rng);
    const excess = (control: (number | null)[]) => base!.map((value, index) => finiteDifference(value, control[index]!));
    return { blockHours, candidate: interval(base!, estimates[0]), trend: interval(trendDraws!, estimates[1]),
      random: interval(randomDraws!, estimates[2]), excessTrend: interval(excess(trendDraws!), finiteDifference(estimates[0], estimates[1])),
      excessRandom: interval(excess(randomDraws!), finiteDifference(estimates[0], estimates[2])) };
  });
}

export function activeEvaluation(data: Dataset, rule: Rule) {
  const rng = mulberry32(SEED);
  const candidate = SCENARIOS.map(scenario => ({ scenario, ...simulate(data, rule, scenario) }));
  const base = candidate[0]!;
  const trend = simulate(data, { ...rule, id: 'trend', window: 168, family: 'TREND' }, SCENARIOS[0]);
  const hold = buyAndHold(data, costs(1));
  const random = randomControl(data, rule, base.trades, rng);
  const inference = bootstrap(data, base, trend, random, rng);
  const randomSummary = random.reason === null ? { point: random.point, grid: random.grid, schedules: random.schedules,
    countPerSchedule: random.countPerSchedule, exposureHours: random.exposureHours, reason: null } : random;
  const excess = { trend: finiteDifference(base.summary.meanReturn, trend.summary.meanReturn),
    random: finiteDifference(base.summary.meanReturn, random.reason === null ? random.point : null),
    buyAndHoldPortfolio: finiteDifference(base.summary.cumulativeReturn, hold?.return ?? null) };
  const thirds = Array.from({ length: 3 }, (_, index) => {
    const from = data.fold.from + Math.floor(index * data.bars.length / 3) * HOUR;
    const to = data.fold.from + Math.floor((index + 1) * data.bars.length / 3) * HOUR;
    const trades = base.trades.filter(trade => trade.decisionTs >= from && trade.decisionTs < to);
    return { from, to, closed: trades.length, meanReturn: mean(trades.map(trade => trade.netReturn)) };
  });
  const weeklyBlocks = new Set(base.trades.map(trade => Math.floor((trade.decisionTs - data.fold.from) / (168 * HOUR)))).size;
  const activeControls = trend.trades.length > 0 && trend.summary.nonOverlapping.unresolved === 0 && random.reason === null;
  const validationCompleteness = base.trades.length >= 80 && base.summary.nonOverlapping.unresolved === 0 && activeControls;
  const validationPass = validationCompleteness && positive(base.summary.meanReturn) && positive(excess.trend) && positive(excess.random);
  const primary = inference[0]!;
  const finalCompleteness = base.trades.length >= 120 && thirds.every(third => third.closed >= 30) && weeklyBlocks >= 30
    && base.summary.nonOverlapping.unresolved === 0 && activeControls && hold !== null
    && [primary.candidate, primary.excessTrend, primary.excessRandom].every(estimate => estimate.validDraws >= MIN_DRAWS);
  const finalPass = finalCompleteness && positive(primary.candidate.lo) && positive(primary.candidate.adjustedLower)
    && positive(primary.excessTrend.adjustedLower) && positive(primary.excessRandom.adjustedLower)
    && thirds.every(third => positive(third.meanReturn)) && positive(candidate[1]!.summary.meanReturn);
  return { candidate: candidate.map(result => ({ scenario: result.scenario, summary: result.summary })),
    controls: { trend: trend.summary, hold, random: randomSummary }, excess, inference, thirds, weeklyBlocks,
    validationGate: { complete: validationCompleteness, pass: validationPass },
    finalGate: { complete: finalCompleteness, pass: finalPass },
    events: { candidate: candidate.map(result => ({ scenario: result.scenario.id, attempts: result.attempts, trades: result.trades })),
      trend: { attempts: trend.attempts, trades: trend.trades } } };
}
