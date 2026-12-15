// T-PD-30 (QAS T-PD-FINAL findings 2 and 3): the one sizing and loss-at-stop rule of the shared contract, used by the
// ticket, the trade cards and the plan check. Pure, no imports.
//
// Sizing: the margin is what leaves the paper balance; the entry fee is paid out of it.
//   notional = margin × leverage / (1 + fee_rate × leverage)
// Loss at the stop: notional × the side-aware stop distance between the entry fill and the stop fill (each with the
// engine's friction: half spread plus slippage), plus the entry fee and the exit fee. Never more than the margin.

/** Fee per side, basis points (backend `COSTS.feeBpsPerSide`). */
export const FEE_BP = 10
/** Friction per fill, basis points: half spread 5 + slippage 10 (backend `COSTS`). */
export const FRICTION_BP = 15

const BP = 10_000

/** The position the margin buys at this leverage, micro-USD (rounded down). */
export function notionalMicro(marginMicro: number, leverage: number): number {
  if (!(marginMicro > 0) || !(leverage >= 1)) return 0
  return Math.floor((marginMicro * leverage * BP) / (BP + FEE_BP * leverage))
}

/** The entry fee on that position, micro-USD (rounded up). */
export function entryFeeMicro(marginMicro: number, leverage: number): number {
  return Math.ceil((notionalMicro(marginMicro, leverage) * FEE_BP) / BP)
}

/**
 * The loss if the stop is hit, all fees and friction included, micro-USD (rounded up, capped at the margin). The stop
 * is a fraction of the reference price (0.01 = 1%) below it for a long, above it for a short.
 */
export function lossAtStopMicro(a: { marginMicro: number; leverage: number; side: 'long' | 'short'; slPct: number }): number {
  const n = notionalMicro(a.marginMicro, a.leverage)
  if (n === 0 || !(a.slPct > 0)) return 0
  const k = FRICTION_BP / BP
  const f = FEE_BP / BP
  const long = a.side === 'long'
  const entry = long ? 1 + k : 1 - k
  const stop = long ? 1 - a.slPct : 1 + a.slPct
  const exit = long ? stop * (1 - k) : stop * (1 + k)
  const qty = n / entry
  const move = long ? entry - exit : exit - entry
  const loss = qty * move + n * f + qty * exit * f
  return Math.min(a.marginMicro, Math.ceil(loss - 1e-6))
}
