import type { PendingOrder } from '@/features/paper/pending-order'

// The sticky "Paper-trade plan N" bar on the signal screen (T-A5-12 item 13). Which of its states applies, as a pure
// function so the three states and the pending-order guard are tested without a screen. The bar never places an order
// itself: signed out it runs the Sign in with Solana flow, otherwise it takes you to the order panel, which keeps the
// size choice, the explanation and the existing guards (pending order, cooldown, one open position, fresh eligibility).

export type PaperCtaAction = 'sign_in' | 'open_order' | 'none'

export interface PaperCtaState {
  kind: 'signed_out' | 'ready' | 'pending' | 'unavailable'
  label: string
  action: PaperCtaAction
  disabled: boolean
  note?: string
}

export function paperCta(input: {
  signedIn: boolean
  /** The saved unconfirmed order: null = none, undefined = still being read from this device. */
  pending: PendingOrder | null | undefined
  eligible: { ok: true } | { ok: false; why: string }
  /** 1-based plan the segment shows. */
  plan: number
  planCount: number
}): PaperCtaState {
  const label = input.planCount > 1 ? `Paper-trade plan ${input.plan}` : 'Paper-trade this plan'
  if (input.signedIn && input.pending) {
    return { action: 'open_order', disabled: false, kind: 'pending', label: 'Order waiting · Check' }
  }
  if (!input.eligible.ok) {
    return { action: 'none', disabled: true, kind: 'unavailable', label, note: input.eligible.why }
  }
  if (!input.signedIn) return { action: 'sign_in', disabled: false, kind: 'signed_out', label }
  return { action: 'open_order', disabled: input.pending === undefined, kind: 'ready', label }
}
