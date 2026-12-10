#!/usr/bin/env node
// Pull the full history of all markets into data/cache/a4/ (git-ignored; bulk raw data is never committed).
// Usage: node scripts/data/backfill.mjs [--index-from 2020-04-01] [--pace-ms 700] [--markets BTC-USD-1H,ETH-USD-1H]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isFlat, parseIndexOhlc, parsePoolOhlcv, splitSettled } from "../../backend/src/lib/candles.ts";
import { MARKETS } from "../../backend/src/lib/markets.ts";
import { cgGet, loadDevVars, OUT, sleep } from "./lib.mjs";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const PACE = Number(arg("--pace-ms", 700));
const INDEX_FROM = Date.parse(arg("--index-from", "2020-04-01") + "T00:00:00Z") / 1000;
const cfg = loadDevVars();
const now = Math.floor(Date.now() / 1000);
const DAY = 86400;

function tolerant(parse, market, rows, wrap, counters) {
  const out = [];
  for (const row of rows) {
    try { out.push(...parse(market, wrap(row))); } catch { counters.rejected++; }
  }
  return out;
}

async function fetchIndex(m, stats, counters) {
  const rows = [];
  const step = 30 * DAY; // provider cap is 31 days per hourly request
  for (let from = INDEX_FROM; from < now; from += step) {
    const to = Math.min(from + step + 2 * 3600, now); // 2 h overlap to test the joins
    const body = await cgGet(cfg, `/coins/${m.coinId}/ohlc/range?vs_currency=usd&from=${from}&to=${to}&interval=hourly`, stats);
    rows.push(...tolerant(parseIndexOhlc, m, body, (r) => [r], counters));
    await sleep(PACE);
  }
  return rows;
}

async function fetchPool(m, stats, counters) {
  const rows = [];
  let before = null;
  for (let page = 0; page < 40; page++) {
    const q = `/onchain/networks/solana/pools/${m.poolAddress}/ohlcv/hour?aggregate=1&limit=1000&currency=usd&token=base${before ? `&before_timestamp=${before}` : ""}`;
    const body = await cgGet(cfg, q, stats);
    const list = body?.data?.attributes?.ohlcv_list ?? [];
    if (list.length === 0) break;
    rows.push(...tolerant(parsePoolOhlcv, m, list, (r) => ({ data: { attributes: { ohlcv_list: [r] } } }), counters));
    const oldest = Math.min(...list.map((r) => r[0]));
    if (before !== null && oldest >= before) break; // cursor did not move
    before = oldest - 1; // docs: pass oldest - 1 (the cursor is inclusive)
    await sleep(PACE);
  }
  return rows;
}

const REPORT = join(OUT, "backfill_report.json");
const report = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, "utf8")) : { markets: {} }; // merge: a filtered run keeps the other markets
report.generated_at = new Date(now * 1000).toISOString();
const ONLY = arg("--markets", "").split(",").filter(Boolean);
for (const m of MARKETS.filter((x) => ONLY.length === 0 || ONLY.includes(x.id))) {
  const stats = { calls: 0, statuses: {} };
  const counters = { rejected: 0 };
  const raw = m.priceKind === "aggregated_index" ? await fetchIndex(m, stats, counters) : await fetchPool(m, stats, counters);

  // duplicates and disagreements before dedupe (first occurrence wins)
  const seen = new Map();
  let duplicates = 0, disagreements = 0;
  for (const b of raw) {
    const prev = seen.get(b.openTs);
    if (!prev) seen.set(b.openTs, b);
    else { duplicates++; if (prev.o !== b.o || prev.h !== b.h || prev.l !== b.l || prev.c !== b.c || prev.v !== b.v) disagreements++; }
  }
  const sorted = [...seen.values()].sort((a, b) => a.openTs - b.openTs);
  const { kept, dropped } = splitSettled(m, sorted, now);

  const gaps = [];
  for (let i = 1; i < kept.length; i++) {
    const missing = (kept[i].openTs - kept[i - 1].openTs) / m.intervalSeconds - 1;
    if (missing > 0) gaps.push({ after_close_ts: kept[i - 1].closeTs, missing_bars: missing });
  }
  const flat = kept.filter(isFlat).length;
  writeFileSync(join(OUT, `${m.id}.json`), JSON.stringify(kept.map((b) => [b.openTs, b.closeTs, b.o, b.h, b.l, b.c, b.v])));
  report.markets[m.id] = {
    api_calls: stats.calls, http_statuses: stats.statuses, network_errors: stats.networkErrors ?? 0,
    bars_stored_in_file: kept.length, first_open_ts: kept[0]?.openTs, last_close_ts: kept.at(-1)?.closeTs,
    duplicate_rows: duplicates, duplicate_disagreements: disagreements, rows_rejected_malformed: counters.rejected,
    forming_or_unsettled_dropped: dropped, flat_bars: flat,
    gap_events: gaps.length, missing_bars: gaps.reduce((s, g) => s + g.missing_bars, 0), gaps,
  };
  console.log(`${m.id}: ${kept.length} bars, ${stats.calls} calls, ${gaps.length} gaps (${report.markets[m.id].missing_bars} bars), ${flat} flat, ${duplicates} duplicate rows (${disagreements} disagree), ${counters.rejected} rejected`);
}
writeFileSync(join(OUT, "backfill_report.json"), JSON.stringify(report, null, 2));
console.log("report: data/cache/a4/backfill_report.json");
