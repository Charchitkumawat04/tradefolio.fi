import { highestHigh, packReservations, quantile, simulateTrade, sma, summarizeOutcomes } from '../../packages/engine/dist/index.js';
import type { Bar, Costs, SimulationResult, TradeResult } from '../../packages/engine/dist/index.js';
import { costs, DELAY, eligible, HORIZON, HOUR, RESERVE } from './policy.ts';
import type { Fold, Rule, Scenario } from './policy.ts';

export interface ResearchBar extends Bar { present: boolean }
export interface Dataset { bars: readonly ResearchBar[]; fold: Fold; clean: Uint32Array }
export const isClosed = (result: SimulationResult): result is TradeResult => result.status === 'CLOSED';
export const mean = (values: readonly number[]): number | null => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export function dataset(bars: readonly ResearchBar[], fold: Fold): Dataset {
  if (bars.length !== (fold.to - fold.from) / HOUR || bars.some((bar, index) => bar.closeTs !== fold.from + index * HOUR)) {
    throw new Error('Dataset does not match its close grid');
  }
  const clean = new Uint32Array(bars.length + 1);
  for (const [index, bar] of bars.entries()) clean[index + 1] = clean[index]! + Number(!bar.valid);
  return { bars, fold, clean };
}

export const contiguous = (data: Dataset, first: number, last: number) => first >= 0 && last < data.bars.length
  && data.clean[last + 1] === data.clean[first];

export function decisionIndices(data: Dataset, rule: Rule, context: 'evaluation' | 'overlay' = 'evaluation'): number[] {
  const { bars, fold } = data;
  const priors = rule.family === 'BREAKOUT' ? highestHigh(bars, rule.window, HOUR) : sma(bars, rule.window, HOUR);
  const decisions: number[] = [];
  for (let index = rule.window; index < bars.length; index++) {
    const bar = bars[index]!;
    if ((context === 'evaluation' && !eligible(fold, bar.closeTs, rule.window)) || !contiguous(data, index - rule.window, index)) continue;
    const prior = priors[index - 1];
    if (prior == null || bar.c <= prior) continue;
    if (rule.family === 'RECLAIM' && !(bars[index - rule.window]!.c < prior && bars[index - 1]!.c <= prior)) continue;
    decisions.push(index);
  }
  return decisions;
}

export function opportunities(data: Dataset, window: number): number[] {
  const slots = data.bars.flatMap((bar, index) => eligible(data.fold, bar.closeTs, window)
    && contiguous(data, index - window, index + HORIZON + DELAY) ? [{ decisionTs: bar.closeTs, index }] : []);
  return packReservations(slots, RESERVE, HOUR).map(slot => slot.index);
}

export function attempt(data: Dataset, index: number, rule: Rule, scenario: Scenario): SimulationResult {
  const { bars } = data;
  let last = Math.min(index + DELAY + HORIZON, bars.length - 1);
  while (last + 1 < bars.length && !bars[last]!.valid) last++;
  return simulateTrade({ decisionBar: bars[index]!, bars: bars.slice(index + 1, last + 1).filter(bar => bar.present),
    costs: costs(scenario.multiplier), sameBarRule: scenario.tie, intervalSeconds: HOUR, entryDelayBars: DELAY,
    spec: { direction: 'LONG', horizonBars: HORIZON, slPct: rule.sl, tpPct: rule.tp } });
}

export const holdingHours = (trade: TradeResult) => Math.max(1, (trade.exitTs - trade.entryTs) / HOUR);
export function roundTrip(entry: number, exit: number, model: Costs): number {
  const friction = (model.halfSpreadBps + model.slippageBpsPerSide) / 10000;
  const fee = model.feeBpsPerSide / 10000;
  return exit * (1 - friction) * (1 - fee) / (entry * (1 + friction) * (1 + fee)) - 1;
}

function liquidate(entryFill: number, mark: number, model: Costs): number {
  const friction = (model.halfSpreadBps + model.slippageBpsPerSide) / 10000;
  const fee = model.feeBpsPerSide / 10000;
  return mark * (1 - friction) * (1 - fee) / (entryFill * (1 + fee));
}

function markEquity(data: Dataset, trades: readonly TradeResult[], model: Costs) {
  let equity = 1;
  let peak = equity;
  let drawdown = 0;
  let staleMarks = 0;
  const mark = (value: number) => {
    peak = Math.max(peak, value);
    drawdown = Math.max(drawdown, 1 - value / peak);
  };
  for (const trade of trades) {
    let price = trade.entryPrice / (1 + (model.halfSpreadBps + model.slippageBpsPerSide) / 10000);
    for (let time = trade.entryTs; time < trade.exitTs; time += HOUR) {
      if (time > trade.entryTs) {
        const bar = data.bars[(time - data.fold.from) / HOUR]!;
        if (bar.valid) price = bar.c;
        else staleMarks++;
      }
      mark(equity * liquidate(trade.entryPrice, price, model));
    }
    equity *= 1 + trade.netReturn;
    mark(equity);
  }
  return { cumulativeReturn: equity - 1, maxDrawdown: drawdown, staleMarks };
}

export function buyAndHold(data: Dataset, model: Costs) {
  const first = data.bars.findIndex((bar, index) => eligible(data.fold, bar.closeTs, 168)
    && contiguous(data, index - 168, index) && data.bars[index + DELAY + 1]?.valid);
  const last = data.bars.findLastIndex(bar => bar.valid);
  const entryIndex = first + DELAY + 1;
  if (first === -1 || last < entryIndex) return null;
  let peak = 1;
  let drawdown = 0;
  const entry = data.bars[entryIndex]!;
  let price = entry.o;
  let staleMarks = 0;
  for (let index = entryIndex - 1; index <= last; index++) {
    const bar = data.bars[index]!;
    if (index >= entryIndex) {
      if (bar.valid) price = bar.c;
      else staleMarks++;
    }
    const mark = 1 + roundTrip(entry.o, price, model);
    peak = Math.max(peak, mark);
    drawdown = Math.max(drawdown, 1 - mark / peak);
  }
  return { return: roundTrip(entry.o, price, model), drawdown, staleMarks, exposureHours: last - entryIndex + 1 };
}

export function simulate(data: Dataset, rule: Rule, scenario: Scenario, indices = decisionIndices(data, rule)) {
  const attempts = indices.map(index => attempt(data, index, rule, scenario));
  const output = summarizeOutcomes(attempts, { reserveBars: RESERVE, intervalSeconds: HOUR });
  const selected = new Set(output.selectedDecisionTs);
  const trades = attempts.filter(isClosed).filter(trade => selected.has(trade.decisionTs));
  const returns = trades.map(trade => trade.netReturn);
  const model = costs(scenario.multiplier);
  const ties = trades.filter(trade => {
    if (trade.exitReason !== 'TP' && trade.exitReason !== 'SL') return false;
    const bar = data.bars[(trade.exitTs - data.fold.from) / HOUR];
    return bar?.valid && bar.openTs >= trade.entryTs && bar.o > trade.slPrice && bar.o < trade.tpPrice
      && bar.l <= trade.slPrice && bar.h >= trade.tpPrice;
  }).length;
  const { equityPath, selectedDecisionTs, ...counts } = output;
  return { attempts, trades, summary: { ...counts, reservations: selectedDecisionTs.length,
    coverageHours: data.bars.length - data.clean[data.bars.length]!, calendarHours: data.bars.length,
    exposureHours: trades.reduce((sum, trade) => sum + holdingHours(trade), 0), ties,
    meanReturn: mean(returns), p05Return: quantile(returns, 0.05), medianReturn: quantile(returns, 0.5), p95Return: quantile(returns, 0.95),
    ...markEquity(data, trades, model), exitEquity: equityPath.at(-1) ?? 1 } };
}
