// Who may use the plan and the diary (T-PD-01 criterion 12). With EXPO_PUBLIC_DIARY_PAYWALL off they are open to all.
// With it on they need an active entitlement from the backend (T-PD-03). Payment screens are a later packet.

export interface Entitlement {
  active: boolean
  /** Unix seconds, or null for no end date. */
  until: number | null
}

export type DiaryAccess = 'open' | 'sign_in' | 'checking' | 'locked'

export function paywallOn(value: string | undefined): boolean {
  return ['1', 'true', 'on', 'yes'].includes((value ?? '').trim().toLowerCase())
}

/**
 * T-PD-08 A5: how a paper order from the card goes out. 'checked': against the plan (if one is saved). 'unchecked': a
 * confirmed "no subscription" (§e.1), or nobody signed in (who cannot send anyway). 'paused': access is still loading or
 * could not be read; nothing is sent until it is known.
 */
export function sendAccess(a: {
  paywall: boolean
  signedIn: boolean
  entitlement: Entitlement | 'error' | undefined
  nowSec: number
}): 'checked' | 'unchecked' | 'paused' {
  if (!a.paywall) return 'checked'
  if (!a.signedIn) return 'unchecked'
  if (a.entitlement === undefined || a.entitlement === 'error') return 'paused'
  if (!a.entitlement.active) return 'unchecked'
  if (a.entitlement.until !== null && a.entitlement.until <= a.nowSec) return 'unchecked'
  return 'checked'
}

export function diaryAccess(a: {
  paywall: boolean
  signedIn: boolean
  /** undefined while the answer is not in; 'error' when it could not be read. */
  entitlement: Entitlement | 'error' | undefined
  nowSec: number
}): DiaryAccess {
  if (!a.paywall) return 'open'
  if (!a.signedIn) return 'sign_in'
  if (a.entitlement === undefined) return 'checking'
  if (a.entitlement === 'error' || !a.entitlement.active) return 'locked'
  if (a.entitlement.until !== null && a.entitlement.until <= a.nowSec) return 'locked'
  return 'open'
}
