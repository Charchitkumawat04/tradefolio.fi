// Stop and target levels in exact integer arithmetic (review A05). Same convention as the app's `orderLevels`
// (mobile/src/features/paper/order-plan.ts): whole basis points, half-up rounding.
// `close * (1 +/- pct)` in binary floating point is off by one micro-USD for some closes (100000100 x 1.015 gives 101500101, the
// exact half-up value is 101500102).

const BP = 10_000n;

/**
 * A percentage as whole basis points (0.015 -> 150), or null when it is not an exact whole number of basis points in (0, 100%).
 * The locked rules only use such values (0.5%, 1%, 1.5%, ...); anything else is refused, not rounded.
 */
export function pctToBp(pct: number): number | null {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return null;
  const bp = Math.round(pct * 10_000);
  if (bp < 1 || bp >= 10_000) return null;
  return Math.abs(pct * 10_000 - bp) < 1e-6 ? bp : null;
}

/** `value * factorBp / 10000`, rounded half up, in BigInt so no intermediate can lose precision. */
function scaled(valueMicro: number, factorBp: bigint): number | null {
  const q = (BigInt(valueMicro) * factorBp + BP / 2n) / BP; // both operands are positive, so integer division is floor
  return q <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(q) : null;
}

/**
 * Stop and target for a LONG plan from the decision close (integer micro-USD). Null if the close or a percentage is unusable, or if
 * the result would not bracket the close (stop below it and above zero, target above it).
 */
export function orderLevels(lastCloseMicro: number, slPct: number, tpPct: number): { sl_price: number; tp_price: number } | null {
  if (!Number.isSafeInteger(lastCloseMicro) || lastCloseMicro <= 0) return null;
  const slBp = pctToBp(slPct);
  const tpBp = pctToBp(tpPct);
  if (slBp === null || tpBp === null) return null;
  const sl = scaled(lastCloseMicro, BP - BigInt(slBp));
  const tp = scaled(lastCloseMicro, BP + BigInt(tpBp));
  if (sl === null || tp === null || sl <= 0 || sl >= lastCloseMicro || tp <= lastCloseMicro) return null;
  return { sl_price: sl, tp_price: tp };
}
