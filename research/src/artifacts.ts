import { atr, quantile, realizedVolatility, rsi, sma, summarizeOutcomes } from '../../packages/engine/dist/index.js';
import type { SimulationResult } from '../../packages/engine/dist/index.js';
import type { Asset, Fold, Rule } from './policy.ts';
import { COINS, costs, DELAY, eligible, FOLDS, HORIZON, HOUR, RESERVE, RULES, SCENARIOS, VERSION } from './policy.ts';
import { attempt, contiguous, dataset, decisionIndices } from './simulation.ts';
import type { Dataset, ResearchBar } from './simulation.ts';
import type { activeEvaluation } from './inference.ts';

const source = (asset: Asset) => ({ provider: 'coingecko', dataset: `coins/${COINS[asset]}/ohlc/range hourly`,
  attribution: 'Data by CoinGecko', attribution_url: 'https://www.coingecko.com/' });

export type Grade = 'PENDING' | 'EVIDENCE_QUALIFIED' | 'NO_EDGE' | 'INSUFFICIENT_EVIDENCE';

export function indicatorTables(asset: Asset, bars: ResearchBar[], from: number, to: number) {
  const indicators: Record<string, { units: string; values: (number | null)[] }> = {
    rsi_14: { units: '0-100', values: rsi(bars, 14, HOUR) },
    atr_14_pct: { units: 'percent', values: atr(bars, 14, HOUR).map((value, index) => value === null ? null : 100 * value / bars[index]!.c) },
    realized_vol_24h: { units: 'sample standard deviation of 24 hourly log returns, fraction, not annualized',
      values: realizedVolatility(bars, 25, HOUR) },
  };
  for (const window of [24, 72, 168]) {
    const averages = sma(bars, window, HOUR);
    const data = dataset(bars, { name: 'development', from, to, embargo: 0 });
    indicators[`dist_mean_${window}h_pct`] = { units: 'percent', values: bars.map((bar, index) => {
      const prior = averages[index - 1];
      return prior == null || !contiguous(data, index - window, index) ? null : 100 * (bar.c / prior - 1);
    }) };
  }
  const tables = Object.fromEntries(Object.entries(indicators).map(([name, { units, values }]) => {
    const sorted = values.filter((value): value is number => value !== null).sort((left, right) => left - right);
    const points = Array.from({ length: 101 }, (_, percentile) => {
      if (!sorted.length) return null;
      const index = (sorted.length - 1) * (percentile / 100);
      const lower = Math.floor(index);
      const weight = index - lower;
      return sorted[lower]! * (1 - weight) + sorted[Math.ceil(index)]! * weight;
    });
    return [name, { n: sorted.length, units, quantiles: points }];
  }));
  return { asset, market_id: `${asset}-USD-1H`, period_from_ts: from, period_to_ts: to, strategy_version: VERSION,
    quantile_method: 'linear at (n-1)*percentile/100; index 0 through 100', indicators: tables, source: source(asset) };
}

function outcome(result: SimulationResult) {
  if (result.status === 'NO_FILL') return result.resolvedTs === null ? 'UNRESOLVED' : 'NO_FILL';
  if (result.status === 'UNRESOLVED') return 'UNRESOLVED';
  if (result.exitReason === 'MANUAL') throw new Error('Manual result not allowed');
  return result.exitReason;
}

type OutcomeSummary = ReturnType<typeof summarizeOutcomes>;
function outcomeMix(summaries: Pick<OutcomeSummary, 'raw' | 'nonOverlapping'>[]) {
  const sum = (field: 'n' | 'tp' | 'sl' | 'timeout') => summaries.reduce((total, summary) => total + summary.raw[field], 0);
  const n = sum('n');
  if (!n) return null;
  return { n, n_effective: summaries.reduce((total, summary) => total + summary.nonOverlapping.n, 0),
    tp_first: sum('tp') / n, sl_first: sum('sl') / n, timeout: sum('timeout') / n };
}

function describeRule(data: Dataset, rule: Rule) {
  const decisions = decisionIndices(data, rule, 'overlay');
  const attempted = decisions.map(index => attempt(data, index, rule, SCENARIOS[0]));
  const rows: number[][] = [];
  for (const index of decisions) {
    const entry = index + DELAY + 1;
    if (!contiguous(data, entry, entry + HORIZON - 1)) continue;
    const open = data.bars[entry]!.o;
    rows.push([0, ...data.bars.slice(entry, entry + HORIZON).map(bar => bar.c / open - 1)]);
  }
  const offsets = Array.from({ length: HORIZON + 1 }, (_, index) => index);
  const forwardBand = rows.length === 0 ? null : {
    n: rows.length, period_from_ts: data.fold.from, period_to_ts: data.fold.to, offsets_h: offsets,
    ...Object.fromEntries([10, 50, 90].map(pct => [`p${pct}`, offsets.map(offset => quantile(rows.map(row => row[offset]!), pct / 100)!)])),
  };
  const perFold = FOLDS.slice(0, 4).map(fold => {
    const inFold = attempted.flatMap(result => {
      if (!eligible(fold, result.decisionTs, rule.window)) return [];
      if (result.status === 'CLOSED' && result.exitTs >= fold.to) return [{ status: 'UNRESOLVED', decisionTs: result.decisionTs,
        entryTs: result.entryTs, entryPrice: result.entryPrice, slPrice: result.slPrice, tpPrice: result.tpPrice,
        lastObservedCloseTs: fold.to - HOUR, gapPending: true } satisfies SimulationResult];
      if (result.status === 'NO_FILL' && result.resolvedTs !== null && result.resolvedTs >= fold.to) return [{ ...result, resolvedTs: null }];
      return [result];
    });
    return summarizeOutcomes(inFold, { reserveBars: RESERVE, intervalSeconds: HOUR });
  });
  const adequate = perFold.every((summary, index) => summary.closedCount >= (index === 3 ? 80 : 25)
    && summary.nonOverlapping.unresolved === 0);
  return { forwardBand, perFold, adequate, pastTriggers: attempted.map(result => ({ trigger_close_ts: result.decisionTs, outcome: outcome(result) })) };
}

export interface RuleArtifact {
  rule_id: string; evidence_grade: Grade; grade_basis: string; setup_id: string | null;
  outcome_period: { from_ts: number; to_ts: number; segment: string };
  outcomes: ReturnType<typeof outcomeMix>; evidence: Record<string, unknown> | null;
  forward_band: ReturnType<typeof describeRule>['forwardBand']; past_triggers: ReturnType<typeof describeRule>['pastTriggers'];
  overlay_notice: string;
}

export interface AssetArtifact {
  asset: Asset; market_id: string; strategy_version: string; state: 'PRE_FINAL' | 'FINAL' | 'NOT_FIT';
  source: ReturnType<typeof source>; development_digests: Record<string, string>; rules: RuleArtifact[];
}

export function overlays(asset: Asset, bars: ResearchBar[], developmentDigests: Record<string, string>, selected: Rule | null,
  validation: ReturnType<typeof activeEvaluation>['validationGate'] | null): AssetArtifact {
  const fold: Fold = { name: 'development', from: FOLDS[0]!.from, to: FOLDS[3]!.to, embargo: 0 };
  const data = dataset(bars, fold);
  const rules = RULES.map(rule => {
    const payload = describeRule(data, rule);
    const isSelected = selected?.id === rule.id;
    const grade: Grade = isSelected ? validation?.pass ? 'PENDING' : validation?.complete ? 'NO_EDGE' : 'INSUFFICIENT_EVIDENCE'
      : payload.adequate ? 'NO_EDGE' : 'INSUFFICIENT_EVIDENCE';
    return { rule_id: rule.id, evidence_grade: grade,
      grade_basis: isSelected ? validation?.pass ? 'SELECTED_AWAITING_LOCKED_TEST' : 'VALIDATION_GATE_FAILED'
        : 'NOT_SELECTED_TRAIN_VALIDATION_DESCRIPTIVE_ONLY', setup_id: null, evidence: null,
      outcome_period: { from_ts: fold.from, to_ts: fold.to, segment: 'TRAIN_VALIDATION' },
      outcomes: outcomeMix(payload.perFold), forward_band: payload.forwardBand, past_triggers: payload.pastTriggers,
      overlay_notice: 'How price moved after past triggers of this rule. Not a forecast.' };
  });
  return { asset, market_id: `${asset}-USD-1H`, strategy_version: VERSION, state: 'PRE_FINAL',
    source: source(asset), development_digests: developmentDigests, rules };
}

export function finalArtifact(prior: AssetArtifact, asset: Asset, rule: Rule, splitDigest: string,
  evaluation: ReturnType<typeof activeEvaluation>): AssetArtifact {
  const fold = FOLDS[4]!;
  const base = evaluation.candidate[0]!.summary;
  const grade = evaluation.finalGate.pass ? 'EVIDENCE_QUALIFIED' : evaluation.finalGate.complete ? 'NO_EDGE' : 'INSUFFICIENT_EVIDENCE';
  const outcomePeriod = { segment: 'TEST', from_ts: fold.from, to_ts: fold.to };
  const mix = outcomeMix([base]);
  const interval = evaluation.inference[0]!;
  const cost = costs(1);
  const rFactor = (1 + cost.feeBpsPerSide / 10000) / rule.sl;
  const setupId = grade === 'EVIDENCE_QUALIFIED' ? `${asset}-${rule.id}-${VERSION}` : null;
  const evidence = mix && base.netExpectancyR !== null && interval.candidate.lo !== null && interval.candidate.hi !== null
    && interval.trend.point !== null ? {
      setup_id: setupId, label: 'PRESET_EVALUATED', market_id: prior.market_id, direction: 'LONG',
      params: { sl: { kind: 'PERCENT', value: rule.sl }, tp: { kind: 'PERCENT', value: rule.tp }, horizon_bars: HORIZON },
      test_window: outcomePeriod, outcomes: mix, net_expectancy_r: { point: base.netExpectancyR,
        lo: interval.candidate.lo * rFactor, hi: interval.candidate.hi * rFactor, ci_level: 0.95, method: '168h circular block bootstrap' },
      median_r: base.medianR, worst_r: base.worstR, profit_factor: base.profitFactor, max_drawdown_r: base.maxDrawdownR,
      costs: { fee_bps_per_side: cost.feeBpsPerSide, half_spread_bps: cost.halfSpreadBps, slippage_bps_per_side: cost.slippageBpsPerSide },
      baseline: { name: 'Trend-only 168h', net_expectancy_r: interval.trend.point * rFactor,
        difference_r: interval.excessTrend.point === null ? null : interval.excessTrend.point * rFactor },
      same_bar_rule: 'STOP_FIRST', methodology: 'ADR 0002; long only; one-hour delay; 24h timeout; 26h reservation',
      limitations: ['Aggregated index is not an executable venue price. Fills, fees and slippage are modelled.'],
      strategy_version: VERSION, dataset_digest: splitDigest, source: prior.source,
    } : null;
  return { ...prior, state: 'FINAL', rules: prior.rules.map(record => record.rule_id !== rule.id ? record : {
    ...record, evidence_grade: grade, grade_basis: 'LOCKED_TEST', setup_id: setupId, evidence: evidence && { ...evidence,
      forward_band: record.forward_band, past_triggers: record.past_triggers }, outcomes: mix, outcome_period: outcomePeriod,
  }) };
}
