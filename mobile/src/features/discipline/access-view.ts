// What the order card may show from the plan, by access (T-PD-08 A7). A user without access gets nothing derived from
// the plan: not the first chip, not whether a plan exists, not an earlier check result. Pure.

import type { DiaryAccess } from './access'
import { defaultChip } from './check'
import { planFigures, type PlanVersion } from './plan'

/** The chip selected first: from the plan's position size only with access; otherwise as if there were no plan. */
export function startingChip(access: DiaryAccess, plan: PlanVersion | null): number {
  // T-PD-08 B2: figures are micro-USD.
  const position = access === 'open' && plan ? planFigures(plan.plan).positionMicro : null
  return defaultChip(position === null ? null : position / 1_000_000)
}

/** The "write your plan" offer: only with access, so it never tells a user without access whether a plan exists. */
export function showPlanOffer(access: DiaryAccess, hasPlan: boolean, offered: boolean): boolean {
  return access === 'open' && !hasPlan && !offered
}

/**
 * Whether the state of the last tap (ticks, reason, the result line, a notice) is kept from one render to the next. It
 * is dropped when access is lost, or when the signal, the plan version, the journey or the account changes (`key`).
 */
export function keepTapState(
  was: { access: DiaryAccess; key: string },
  now: { access: DiaryAccess; key: string },
): boolean {
  if (was.key !== now.key) return false
  return !(was.access === 'open' && now.access !== 'open')
}
