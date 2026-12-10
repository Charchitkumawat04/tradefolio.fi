import { readFileSync, writeFileSync } from 'node:fs';
import {
  applyLedgerEvents, atr, circularBlockBootstrap, createLedger, ema, equityMicroUsd, highestHigh, lowestLow,
  movingBlockBootstrap, mulberry32, packReservations, percentRank, placeOrder, quantile, realizedVolatility,
  requestManualClose, rsi, simulateTrade, sma, step, summarizeOutcomes, trueRange,
} from '../dist/index.js';

const hour = 3600;
const usd = 1_000_000;
const bar = (index, o, h, l, c, valid = true, v = null) => ({
  openTs: index * hour, closeTs: (index + 1) * hour, o, h, l, c, v, valid,
});
const dollarBar = (index, open, high, low, close) => bar(index, open * usd, high * usd, low * usd, close * usd);
const zero = { feeBpsPerSide: 0, halfSpreadBps: 0, slippageBpsPerSide: 0 };
const friction = { feeBpsPerSide: 100, halfSpreadBps: 100, slippageBpsPerSide: 100 };
const long = { direction: 'LONG', slPrice: 90, tpPrice: 120, horizonBars: 2 };
const short = { direction: 'SHORT', slPrice: 110, tpPrice: 80, horizonBars: 2 };
const relative = { direction: 'LONG', slPct: 0.1, tpPct: 0.2, horizonBars: 2 };
const quietEntry = bar(2, 100, 105, 95, 101);
const both = bar(2, 100, 120, 90, 110);
const simulation = { decisionBar: bar(0, 99, 101, 98, 100), spec: long, costs: zero };
const executionCases = [
  ['delayed entry and both-side friction', { spec: relative, costs: friction, qty: 2,
    bars: [bar(1, 160, 200, 70, 100), bar(2, 100, 122, 95, 110), bar(3, 110, 125, 95, 120)] }],
  ['short target and both-side friction', { spec: short, costs: friction, qty: 2, bars: [bar(2, 100, 102, 78, 90)] }],
  ['open gaps below the stop', { costs: friction, bars: [quietEntry, bar(3, 85, 130, 80, 100)] }],
  ['open gaps above the target', { bars: [quietEntry, bar(3, 125, 130, 80, 100)] }],
  ['intrabar tie, default', { bars: [both] }],
  ['intrabar tie, sensitivity', { bars: [both], sameBarRule: 'TARGET_FIRST' }],
  ['timeout after two execution intervals', { bars: [quietEntry, bar(3, 101, 112, 93, 106)] }],
  ['manual close before intrabar excursions', { bars: [quietEntry, bar(3, 101, 122, 89, 106)], manualCloseTs: 3 * hour }],
  ['scheduled entry missing', { bars: [bar(3, 101, 112, 93, 106)] }],
  ['flat entry', { bars: [bar(2, 100, 100, 100, 100)] }],
  ['invalid bar forces recovery below stop', { bars: [quietEntry, bar(3, 0, 0, 0, 0, false), bar(5, 85, 117, 84, 105)] }],
  ['missing bar forces short recovery at stop', { spec: short, bars: [quietEntry, bar(5, 80, 85, 72, 75)] }],
  ['open at snapshot end', { bars: [quietEntry] }],
  ['unresolved gap at snapshot end', { bars: [quietEntry, bar(3, 100, 100, 100, 100)] }],
  ['snapshot ends before scheduled entry', { bars: [] }],
].map(([name, options]) => {
  const input = { ...simulation, ...options };
  return { name, input, output: simulateTrade(input) };
});

const indicatorBars = [bar(0, 10, 12, 8, 10, true, 3), bar(1, 11, 14, 9, 12, true, 2),
  bar(2, 12, 14, 9, 11, true, 2), bar(3, 11, 17, 10, 15), bar(5, 15, 16, 14, 15, true, 2),
  bar(6, 15, 15, 15, 15), bar(7, 20, 25, 18, 24), bar(8, 20, 25, 18, 22),
  bar(9, 0, 0, 0, 0, false), bar(10, 20, 22, 18, 21)];
const indicators = {
  input: { bars: indicatorBars, intervalSeconds: hour, priceWindow: 2, volatilityWindow: 3, rankWindow: 3 },
  output: {
    sma: sma(indicatorBars, 2), ema: ema(indicatorBars, 2), rsi: rsi(indicatorBars, 2), trueRange: trueRange(indicatorBars),
    atr: atr(indicatorBars, 2), highestHigh: highestHigh(indicatorBars, 2), lowestLow: lowestLow(indicatorBars, 2),
    realizedVolatility: realizedVolatility(indicatorBars, 3), percentRankClose: percentRank(indicatorBars, 3),
    percentRankVolume: percentRank(indicatorBars, 3, 'v'),
  },
};

const paperCosts = { ...zero, feeBpsPerSide: 100 };
function paperFixture(name, startingCashMicroUsd, spec, bars, manualRequestBeforeIndex) {
  const decisionBar = dollarBar(0, 99, 101, 98, 100);
  const request = { id: name, notionalMicroUsd: 101 * usd, leverage: 1, ...spec };
  const placed = placeOrder(createLedger(startingCashMicroUsd), request, decisionBar, paperCosts);
  let ledger = applyLedgerEvents(createLedger(startingCashMicroUsd), placed.events);
  let order = placed.order;
  const afterPlacement = { events: placed.events, ledger, status: order.status };
  const afterBars = bars.map((current, index) => {
    if (index === manualRequestBeforeIndex) order = requestManualClose(order, current.openTs);
    const next = step(order, current, paperCosts);
    ledger = applyLedgerEvents(ledger, next.events);
    order = next.order;
    return { status: order.status, events: next.events, ledger, equityMicroUsd: equityMicroUsd(ledger, current.c) };
  });
  const terminal = order.status === 'CLOSED' ? { entry: order.entry, exit: order.exit, exitPrice: order.exitPrice,
    settlement: order.settlement } : order.status === 'CANCELLED' ? { reason: order.reason } : null;
  return { name, input: { startingCashMicroUsd, decisionBar, request, costs: paperCosts, bars, manualRequestBeforeIndex },
    output: { afterPlacement, afterBars, terminal } };
}

const paperLong = { ...long, slPrice: long.slPrice * usd, tpPrice: long.tpPrice * usd };
const paperShort = { ...short, slPrice: short.slPrice * usd, tpPrice: short.tpPrice * usd };
const ledgerCases = [
  paperFixture('manual and duplicate', 200 * usd, paperLong, [dollarBar(2, 100, 105, 95, 103),
    dollarBar(3, 105, 122, 85, 110), dollarBar(3, 105, 122, 85, 110)], 1),
  paperFixture('gap beyond short collateral', 101 * usd, paperShort, [dollarBar(2, 100, 105, 95, 103),
    dollarBar(5, 250, 280, 245, 260)], null),
  paperFixture('cancel and release', 200 * usd, paperLong, [dollarBar(2, 100, 100, 100, 100)], null),
];

const decisions = [0, 1, 2, 4, 5, 7].map((index) => ({ decisionTs: index * hour }));
const alignedSeries = [{ returns: [0, 4, 9], counts: [0, 2, 1] }, { returns: [0, 12, 27], counts: [0, 2, 1] },
  { returns: [0, 0, 5], counts: [0, 0, 1] }];
const bootstrapOptions = { blockLength: 2, seed: 1, replicates: 8, confidenceLevel: 0.8 };
const sparseOptions = { ...bootstrapOptions, blockLength: 1 };
const selectedCases = [4, 5, 3, 8, 12, 7];
const outcomes = selectedCases.map((caseIndex, index) => {
  const timestamp = index * hour;
  const outcome = executionCases[caseIndex].output;
  const offset = timestamp - outcome.decisionTs;
  if (outcome.status === 'NO_FILL') return { ...outcome, decisionTs: timestamp,
    scheduledEntryTs: outcome.scheduledEntryTs + offset, resolvedTs: outcome.resolvedTs === null ? null : outcome.resolvedTs + offset };
  if (outcome.status === 'UNRESOLVED') return { ...outcome, decisionTs: timestamp,
    entryTs: outcome.entryTs + offset, lastObservedCloseTs: outcome.lastObservedCloseTs + offset };
  return { ...outcome, decisionTs: timestamp, entryTs: outcome.entryTs + offset, exitTs: outcome.exitTs + offset };
});
const numbers = [1, 3, 9];
const probability = 0.75;
const statsOptions = { reserveBars: 2, intervalSeconds: hour };
const rng = mulberry32(bootstrapOptions.seed);
const statistics = {
  input: { decisions, reserveBars: 3, intervalSeconds: hour, alignedSeries, bootstrapOptions, sparseOptions,
    outcomes, statsOptions, numbers, probability },
  output: { picked: packReservations(decisions, 3), summary: summarizeOutcomes(outcomes, statsOptions),
    randomWords: Array.from({ length: 8 }, () => rng() * 2 ** 32), quantile: quantile(numbers, probability),
    circular: circularBlockBootstrap(alignedSeries, bootstrapOptions), sparse: circularBlockBootstrap(alignedSeries, sparseOptions),
    moving: movingBlockBootstrap(numbers, bootstrapOptions) },
};

const fixtures = {
  execution: { cases: executionCases }, indicators, ledger: { cases: ledgerCases }, statistics,
};
const check = process.argv.includes('--check');
for (const [name, payload] of Object.entries(fixtures)) {
  const path = new URL(`../../../fixtures/engine/${name}.json`, import.meta.url);
  const serialized = JSON.stringify({ synthetic: true, schemaVersion: 1, ...payload }, null, 2) + '\n';
  if (!check) writeFileSync(path, serialized);
  else if (readFileSync(path, 'utf8') !== serialized) throw new Error(`fixture drift: ${name}`);
}
