// The one place that decides whether a pair of timestamps is a date window the app may print (T-A5-21, T-A5-22,
// T-A5-24). A leaf module, so charts and signals can both use it without importing each other.

export type Period = { from_ts: number; to_ts: number }

/** Seconds: 2009-01-01 and 2100-01-01 UTC. Market data for this app starts in 2020; anything outside is not a date. */
const MIN_TS = 1230768000
const MAX_TS = 4102444800

/** A bound is usable only if it is a finite number inside the sane range AND `Date` can turn it into a real date. */
function usableTimestamp(ts: unknown): ts is number {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts < MIN_TS || ts > MAX_TS) return false
  return Number.isFinite(new Date(ts * 1000).getTime())
}

/**
 * A usable date window: both bounds usable timestamps and from <= to. Anything else (a missing bound, NaN, a window that
 * runs backwards, a value `Date` cannot format) is not a period, so it can never be printed as one. API responses are not
 * shape-checked, hence the runtime checks.
 */
export function validPeriod(p: Partial<Period> | null | undefined): Period | null {
  if (!p) return null
  const { from_ts, to_ts } = p
  if (!usableTimestamp(from_ts) || !usableTimestamp(to_ts) || from_ts > to_ts) return null
  return { from_ts, to_ts }
}
