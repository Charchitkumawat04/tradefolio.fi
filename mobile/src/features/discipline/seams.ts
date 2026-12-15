// The seams between the discipline system (T-PD-01) and the wallet work of T-PD-04, which lives in
// `features/subscription` and `features/capital`. T-PD-04 replaces only the bodies of these hooks; nothing else in
// `features/discipline` needs to change.

import {
  useCapital,
  useCommittedCapitalUsd as useCommittedCapitalUsdFromBackend,
  useJourney as useJourneyFromBackend,
} from '@/features/capital/use-capital'
import {
  useEntitlementAtTap as useEntitlementAtTapFromBackend,
  useEntitlement as useEntitlementFromBackend,
} from '@/features/subscription/use-subscription'

import type { Entitlement } from './access'

/**
 * The session wallet's subscription to the plan and diary (12 USDC a month).
 * - `undefined` while the answer is not in;
 * - `'error'` when it could not be read;
 * - otherwise `{ active, until }`.
 * Only read when EXPO_PUBLIC_DIARY_PAYWALL is on. Until T-PD-04 provides it, nobody is entitled, so with the flag on
 * the plan and diary show the paywall.
 */
export function useEntitlement(): Entitlement | 'error' | undefined {
  return useEntitlementFromBackend()
}

/** T-PD-08 A5/A7: a function that reads the entitlement from the backend again, now (at a tap or on focus). */
export function useEntitlementAtTap(): () => Promise<Entitlement | 'error' | undefined> {
  return useEntitlementAtTapFromBackend()
}

/**
 * The paper capital the wallet committed on chain, in US dollars, or `null` when none is committed (or not known yet).
 * Until T-PD-04 provides it: `null`, and the plan's "Trading capital" is typed by the user as today.
 */
export function useCommittedCapitalUsd(): number | null {
  return useCommittedCapitalUsdFromBackend()
}

/**
 * The current journey number (kill switch, DISCIPLINE_BRIEF.md): 1 until the user ends a journey and starts again.
 * New diary entries carry it; the score and the summaries cover it.
 */
export function useJourney(): number {
  return useJourneyFromBackend()
}

/**
 * T-PD-08 A3: the journey read again at the tap (the capital is refetched); the last known one if that read fails, since
 * the backend itself refuses an order from a wallet whose commitment it does not have.
 */
export function useJourneyAtTap(): () => Promise<number> {
  const capital = useCapital()
  const refetch = capital.refetch
  const known = capital.data?.journey ?? 1
  return async () => {
    const r = await refetch().catch(() => null)
    return r?.data?.journey ?? known
  }
}
