// T-PD-08 A3: from the tap to the end of the send there is one lock, and inside it, immediately before the send, the
// check runs again on fresh values. If anything the user saw has changed, nothing is sent and the changes are named.
// Pure: the fresh values are read by the caller (order-check.tsx) and passed in.

import { canPlace, type CheckOutcome } from './check'
import { usd } from './plan'

/** How the order would go out: checked against the plan, unchecked (confirmed no subscription), or paused (A5). */
export type SendAccess = 'checked' | 'unchecked' | 'paused'

/** What the user saw when they tapped, and the same values read again inside the lock. */
export interface SeenAtTap {
  wallet: string
  journey: number
  access: SendAccess
  planVersion: number | null
  limits: { loss: number; trades: number } | null
  outcome: CheckOutcome['outcome'] | null
  breakList: string
  signalId: string
  sizeUsd: number
  stopPct: number | null
}

export interface Recheck {
  seen: SeenAtTap
  /** The fresh check; null on the unchecked path. */
  outcome: CheckOutcome | null
  /** A reason nothing can be sent now (count not trusted, store not readable, access unknown...). */
  blocked?: string
}

export type GuardedResult<R> =
  | { kind: 'sent'; result: R }
  | { kind: 'changed'; changes: string[] }
  | { kind: 'blocked'; reason: string }

export function createSendLock() {
  let held = false
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())
  return {
    /** True when this tap may go on; false when a send is already running (the tap does nothing). */
    acquire(): boolean {
      if (held) return false
      held = true
      emit()
      return true
    },
    busy: () => held,
    release() {
      if (!held) return
      held = false
      emit()
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
  }
}
export type SendLock = ReturnType<typeof createSendLock>

/** One lock for the whole app: two order cards cannot send at once either. */
export const sendLock = createSendLock()

/** The key the ticks and the reason belong to; a change of any part clears them. */
export const formKey = (k: { signalId: string; planVersion: number | null; wallet: string; journey: number }) =>
  `${k.wallet}|${k.journey}|${k.signalId}|${k.planVersion ?? 'none'}`

export function whatChanged(was: SeenAtTap, now: SeenAtTap): string[] {
  const out: string[] = []
  if (was.wallet !== now.wallet) out.push('You are signed in with another wallet.')
  if (was.journey !== now.journey) out.push(`Your paper journey changed to journey ${now.journey}.`)
  if (was.access !== now.access) {
    out.push(
      now.access === 'paused'
        ? 'Your access to the plan could not be confirmed.'
        : now.access === 'unchecked'
          ? 'Your plan and diary are no longer active.'
          : 'Your plan and diary are now active.',
    )
  }
  if (was.planVersion !== now.planVersion) {
    out.push(
      was.planVersion === null || now.planVersion === null
        ? 'Your plan changed.'
        : `Your plan changed (version ${was.planVersion} to ${now.planVersion}).`,
    )
  } else if (was.limits && now.limits && (was.limits.loss !== now.limits.loss || was.limits.trades !== now.limits.trades)) {
    out.push("Today's limits changed.")
  }
  if (was.signalId !== now.signalId) out.push('The signal changed.')
  if (was.sizeUsd !== now.sizeUsd) out.push(`The order size changed to ${usd(now.sizeUsd).replace(/\.00$/, '')}.`)
  if (was.stopPct !== now.stopPct) out.push("The signal's stop changed.")
  return out
}

function outcomeChange(was: SeenAtTap, fresh: CheckOutcome, confirmedBreak: boolean): string | null {
  if (fresh.outcome === 'hard')
    return `It is now past a hard limit. ${fresh.hardBanner?.title ?? ''}`.trim()
  if (was.outcome !== fresh.outcome) {
    return fresh.outcome === 'breaks'
      ? `It no longer matches your plan: ${fresh.breakList}.`
      : 'It now follows your plan. Check it again.'
  }
  if (confirmedBreak && was.breakList !== fresh.breakList)
    return `What it breaks changed: ${fresh.breakList}. Confirm again.`
  return null
}

/**
 * Runs with the lock already held (taken at the tap) and always releases it. Reads everything again (`recheck`),
 * compares it with what the user saw, and sends only if nothing changed and the fresh check allows it.
 */
export async function guardedSend<R>(a: {
  lock: SendLock
  seen: SeenAtTap
  recheck: () => Promise<Recheck>
  confirmedBreak: boolean
  reasoning: string
  send: (fresh: Recheck) => Promise<R>
}): Promise<GuardedResult<R>> {
  try {
    const fresh = await a.recheck()
    if (fresh.blocked) return { kind: 'blocked', reason: fresh.blocked }
    const changes = whatChanged(a.seen, fresh.seen)
    if (fresh.outcome) {
      const c = outcomeChange(a.seen, fresh.outcome, a.confirmedBreak)
      if (c) changes.push(c)
      else if (!canPlace(fresh.outcome, { confirmedBreak: a.confirmedBreak, reasoning: a.reasoning }))
        changes.push('It cannot be placed as it is now.')
    }
    if (changes.length) return { changes, kind: 'changed' }
    return { kind: 'sent', result: await a.send(fresh) }
  } finally {
    a.lock.release()
  }
}
