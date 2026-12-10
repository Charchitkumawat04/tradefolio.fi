// Differential-test driver: runs the real engine on JSON-lines cases.
// Usage: node qa/reference/engine_driver.mts <engine-src-dir-with-.ts-imports> <cases.jsonl>
// The engine source is not modified; differential.py copies it to a scratch directory and
// rewrites only its relative import extensions so Node can strip the types.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const [dir, file] = process.argv.slice(2);
const E: any = await import(pathToFileURL(join(dir, 'index.ts')).href);

function paper(i: any) {
  const placed = E.placeOrder(E.createLedger(i.startingCashMicroUsd), i.request, i.decisionBar, i.costs);
  let ledger = E.applyLedgerEvents(E.createLedger(i.startingCashMicroUsd), placed.events);
  let order = placed.order;
  const afterPlacement = { events: placed.events, ledger, status: order.status };
  let mark = i.decisionBar.c;
  const afterBars = i.bars.map((current: any, index: number) => {
    if (index === i.manualRequestBeforeIndex && order.status === 'OPEN') order = E.requestManualClose(order, current.openTs);
    const next = E.step(order, current, i.costs);
    ledger = E.applyLedgerEvents(ledger, next.events);
    order = next.order;
    const usable = current.valid && !(current.o === current.h && current.h === current.l && current.l === current.c);
    if (usable) mark = current.c; // the caller marks at the last usable close (stale during gaps)
    return { status: order.status, events: next.events, ledger, equityMicroUsd: E.equityMicroUsd(ledger, mark) };
  });
  const terminal = order.status === 'CLOSED' ? { entry: order.entry, exit: order.exit, exitPrice: order.exitPrice,
    settlement: order.settlement } : order.status === 'CANCELLED' ? { reason: order.reason } : null;
  return { afterPlacement, afterBars, terminal };
}

const run: Record<string, (i: any) => unknown> = {
  sim: (i) => E.simulateTrade(i),
  paper,
  summary: (i) => E.summarizeOutcomes(i.outcomes, i.options),
  cbb: (i) => E.circularBlockBootstrap(i.series, i.options),
  mbb: (i) => E.movingBlockBootstrap(i.numbers, i.options),
  quantile: (i) => E.quantile(i.numbers, i.p),
  pack: (i) => E.packReservations(i.decisions, i.reserveBars),
  words: (i) => { const r = E.mulberry32(i.seed); return Array.from({ length: i.n }, () => r() * 2 ** 32); },
  ind: (i) => ({
    sma: E.sma(i.bars, i.w), ema: E.ema(i.bars, i.w), rsi: E.rsi(i.bars, i.w), trueRange: E.trueRange(i.bars),
    atr: E.atr(i.bars, i.w), highestHigh: E.highestHigh(i.bars, i.w), lowestLow: E.lowestLow(i.bars, i.w),
    realizedVolatility: E.realizedVolatility(i.bars, i.vw), percentRankClose: E.percentRank(i.bars, i.rw),
    percentRankVolume: E.percentRank(i.bars, i.rw, 'v'),
  }),
};

for (const line of readFileSync(file, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const c = JSON.parse(line);
  try {
    console.log(JSON.stringify({ ok: run[c.kind]!(c.input) }));
  } catch (error) {
    console.log(JSON.stringify({ error: String((error as Error).message ?? error) }));
  }
}
