// Pure candle normalisation. Erasable TypeScript only (imported by Node scripts).
import type { MarketConfig } from "./markets.ts";

export interface Candle {
  openTs: number;
  closeTs: number;
  o: number; // integer micro-USD
  h: number;
  l: number;
  c: number;
  v: number | null; // integer micro-USD traded in the bar
}

export class ProviderShapeError extends Error {}

export function microUsd(x: number): number {
  return Math.round(x * 1_000_000);
}

function num(x: unknown, what: string): number {
  if (typeof x !== "number" || !Number.isFinite(x)) throw new ProviderShapeError(`malformed ${what}`);
  return x;
}

function build(market: MarketConfig, ts: number, o: number, h: number, l: number, c: number, v: number | null): Candle {
  if (!Number.isInteger(ts) || ts % market.intervalSeconds !== 0) throw new ProviderShapeError("off-grid timestamp");
  const openTs = market.stamp === "close" ? ts - market.intervalSeconds : ts;
  const closeTs = market.stamp === "close" ? ts : ts + market.intervalSeconds;
  // Validate the provider's unrounded numbers first: rounding must not be able to repair a violation.
  if (!(o > 0 && h > 0 && l > 0 && c > 0)) throw new ProviderShapeError("non-positive price");
  if (l > h || l > o || l > c || h < o || h < c) throw new ProviderShapeError("ohlc violation");
  const bar: Candle = { openTs, closeTs, o: microUsd(o), h: microUsd(h), l: microUsd(l), c: microUsd(c), v };
  for (const x of [bar.o, bar.h, bar.l, bar.c, bar.openTs, bar.closeTs, ...(v === null ? [] : [v])]) {
    if (!Number.isSafeInteger(x)) throw new ProviderShapeError("value outside the safe integer range");
  }
  if (bar.o <= 0 || bar.h <= 0 || bar.l <= 0 || bar.c <= 0) throw new ProviderShapeError("non-positive price");
  if (bar.l > bar.h || bar.l > bar.o || bar.l > bar.c || bar.h < bar.o || bar.h < bar.c) {
    throw new ProviderShapeError("ohlc violation");
  }
  return bar;
}

/** Aggregated index: `[[ts_ms, o, h, l, c], ...]`, timestamp = candle close. */
export function parseIndexOhlc(market: MarketConfig, body: unknown, maxRows = Infinity): Candle[] {
  if (!Array.isArray(body)) throw new ProviderShapeError("index body is not an array");
  if (body.length > maxRows) throw new ProviderShapeError(`too many rows (${body.length})`); // checked before any row is parsed
  return body.map((row) => {
    if (!Array.isArray(row) || row.length < 5) throw new ProviderShapeError("index row shape");
    const ms = num(row[0], "timestamp");
    if (ms % 1000 !== 0) throw new ProviderShapeError("off-grid timestamp");
    return build(market, ms / 1000, num(row[1], "o"), num(row[2], "h"), num(row[3], "l"), num(row[4], "c"), null);
  });
}

/** Pool OHLCV: `data.attributes.ohlcv_list = [[ts_s, o, h, l, c, volume_usd], ...]`, timestamp = candle open. */
export function parsePoolOhlcv(market: MarketConfig, body: unknown, maxRows = Infinity): Candle[] {
  const list = (body as { data?: { attributes?: { ohlcv_list?: unknown } } } | null)?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) throw new ProviderShapeError("pool body has no ohlcv_list");
  if (list.length > maxRows) throw new ProviderShapeError(`too many rows (${list.length})`); // raw count, before zero-volume rows are discarded
  const out: Candle[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) throw new ProviderShapeError("pool row shape");
    const vol = num(row[5], "volume");
    if (vol < 0) throw new ProviderShapeError("negative volume");
    if (vol === 0) continue; // zero volume = a synthetic placeholder bar with no trades, never stored as a candle
    out.push(build(market, num(row[0], "timestamp"), num(row[1], "o"), num(row[2], "h"), num(row[3], "l"), num(row[4], "c"), microUsd(vol)));
  }
  return out;
}

/** Sort ascending by open time; the first occurrence of a duplicate stamp wins. */
export function sortDedupe(bars: Candle[]): Candle[] {
  const seen = new Map<number, Candle>();
  for (const b of bars) if (!seen.has(b.openTs)) seen.set(b.openTs, b);
  return [...seen.values()].sort((a, b) => a.openTs - b.openTs);
}

/**
 * Keep only settled bars: close_ts <= now - settle margin. This drops the still-forming bar for both
 * stamp conventions (a pool bar stamped at open has close in the future; an index bar stamped after now is future).
 */
export function splitSettled(market: MarketConfig, bars: Candle[], now: number) {
  const limit = now - market.settleMarginSeconds;
  const kept: Candle[] = [];
  let dropped = 0;
  for (const b of bars) {
    if (b.closeTs <= limit) kept.push(b);
    else dropped++;
  }
  return { kept, dropped };
}

export function isFlat(b: { o: number; h: number; l: number; c: number }): boolean {
  return b.o === b.h && b.h === b.l && b.l === b.c;
}
