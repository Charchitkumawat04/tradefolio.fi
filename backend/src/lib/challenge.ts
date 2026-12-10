// Deterministic challenge selection and outcome maths. Pure; erasable TypeScript only
// (imported by Node scripts under scripts/data and by the Worker).

export const VISIBLE_BARS = 72;
export const HORIZON_BARS = 24;
export const HOUR = 3600;
export const FLAT_THRESHOLD_BPS = 25; // |change| < 0.25% is FLAT

/** [open_ts, close_ts, o, h, l, c], integer micro-USD. */
export type Bar = [number, number, number, number, number, number];
export interface StoredBar extends Array<number> {}

export type Outcome = "UP" | "DOWN" | "FLAT";

export interface Resolved {
  actual: Outcome;
  changePct: number;
  explanation: string[];
}

export function classify(c0: number, c24: number): Outcome {
  const delta = c24 - c0;
  // |delta| / c0 < 0.0025  <=>  |delta| * 400 < c0 (exact integer test)
  if (Math.abs(delta) * 400 < c0) return "FLAT";
  return delta > 0 ? "UP" : "DOWN";
}

export function pct(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

function fmt(x: number): string {
  return (x >= 0 ? "+" : "") + x.toFixed(2) + "%";
}

export function resolve(visible: Bar[], future: Bar[]): Resolved {
  const c0 = visible[visible.length - 1]![5];
  const c24 = future[future.length - 1]![5];
  const actual = classify(c0, c24);
  const changePct = pct(((c24 - c0) / c0) * 100);
  const firstOpen = visible[0]![2];
  const trend = ((c0 - firstOpen) / firstOpen) * 100;
  const trendDir = c0 > firstOpen ? "up" : c0 < firstOpen ? "down" : "flat";
  let hi = -Infinity;
  let lo = Infinity;
  for (const b of future) {
    if (b[3] > hi) hi = b[3];
    if (b[4] < lo) lo = b[4];
  }
  const range = ((hi - lo) / c0) * 100;
  const first =
    actual === "FLAT"
      ? `Price closed ${fmt(changePct)} 24 hours after the cutoff, inside the 0.25% flat band, so the challenge is not scored.`
      : `Price closed ${fmt(changePct)} (${actual === "UP" ? "higher" : "lower"}) 24 hours after the cutoff.`;
  return {
    actual,
    changePct,
    explanation: [
      first,
      `The 72 bars before the cutoff trended ${trendDir} (${fmt(trend)} from first open to last close).`,
      `The realized high-to-low range over the next 24 hours was ${range.toFixed(2)}% of the cutoff close.`,
    ],
  };
}

// ---- seeded sampling --------------------------------------------------------------------------

function xmur3(str: string): () => number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266561389);
    return (h ^= h >>> 16) >>> 0;
  };
}

export function mulberry32(seed: string): () => number {
  let a = xmur3(seed)();
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface YearLog {
  quota: number;
  picked: number;
  skippedMissing: number;
  skippedFlat: number;
  redraws: number;
  gridSize: number;
}

export interface Selection {
  cutoffTs: number;
  visible: Bar[];
  future: Bar[];
}

export interface SelectOptions {
  seed: string;
  perYear: number;
  maxDrawsPerYear?: number;
}

function yearStart(y: number): number {
  return Date.UTC(y, 0, 1) / 1000;
}

/**
 * Cutoff T = close time of the last visible bar. The window needs closes T-71h .. T+24h, all present and
 * non-flat. Cutoffs are drawn uniformly (seeded) from each calendar year present, an equal number per year.
 * A draw is skipped only because a window bar is missing or flat; outcomes are never inspected.
 */
export function selectChallenges(bars: Bar[], opts: SelectOptions) {
  const rand = mulberry32(opts.seed);
  const byClose = new Map<number, Bar>();
  for (const b of bars) byClose.set(b[1], b);
  const closes = bars.map((b) => b[1]).sort((a, b) => a - b);
  const first = closes[0]!;
  const last = closes[closes.length - 1]!;
  const minT = first + (VISIBLE_BARS - 1) * HOUR;
  const maxT = last - HORIZON_BARS * HOUR;
  const years = [...new Set(closes.map((t) => new Date(t * 1000).getUTCFullYear()))].sort();
  const logs: Record<string, YearLog> = {};
  const picks: Selection[] = [];
  const maxDraws = opts.maxDrawsPerYear ?? 5000;

  for (const y of years) {
    const lo = Math.max(minT, yearStart(y) + HOUR); // first close inside the year is 01:00
    const hi = Math.min(maxT, yearStart(y + 1)); // a close at exactly Jan 1 00:00 belongs to the prior year's last hour
    const alignedLo = Math.ceil(lo / HOUR) * HOUR;
    const n = hi >= alignedLo ? Math.floor((hi - alignedLo) / HOUR) + 1 : 0;
    const log: YearLog = { quota: opts.perYear, picked: 0, skippedMissing: 0, skippedFlat: 0, redraws: 0, gridSize: n };
    logs[y] = log;
    const taken = new Set<number>();
    let draws = 0;
    while (log.picked < opts.perYear && n > 0 && draws < maxDraws) {
      draws++;
      const T = alignedLo + Math.floor(rand() * n) * HOUR;
      if (taken.has(T)) {
        log.redraws++;
        continue;
      }
      taken.add(T);
      const visible: Bar[] = [];
      const future: Bar[] = [];
      let missing = false;
      let flat = false;
      for (let k = -(VISIBLE_BARS - 1); k <= HORIZON_BARS; k++) {
        const b = byClose.get(T + k * HOUR);
        if (!b) {
          missing = true;
          continue;
        }
        if (b[2] === b[3] && b[3] === b[4] && b[4] === b[5]) flat = true;
        (k <= 0 ? visible : future).push(b);
      }
      if (missing) {
        log.skippedMissing++;
        continue;
      }
      if (flat) {
        log.skippedFlat++;
        continue;
      }
      log.picked++;
      picks.push({ cutoffTs: T, visible, future });
    }
  }

  // Serving order: seeded shuffle, so the sequence does not reveal chronology. Ids are seeded hex.
  const order = picks.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const ids = new Set<string>();
  const out = order.map((idx, position) => {
    let id = "";
    do {
      id = "ch_" + Array.from({ length: 5 }, () => Math.floor(rand() * 256).toString(16).padStart(2, "0")).join("");
    } while (ids.has(id));
    ids.add(id);
    return { id, position, ...picks[idx]! };
  });
  return { challenges: out, log: logs };
}
