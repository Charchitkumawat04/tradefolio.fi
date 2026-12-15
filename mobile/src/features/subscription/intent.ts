// T-PD-05 rule (a): one payment intent per purchase. Each GET /v1/subscription/payment-instructions without a query
// issues a new intent, so the reference of the purchase in progress is kept on the phone, reused with ?reference=, and
// a new one is asked for only when that intent is paid (then the entitlement is read, never a second payment) or
// expired (or unknown to the server). Pure: the store and the endpoints are passed in.

import { ShowAgain, TX_MARGIN_SEC } from '@/features/capital/wallet-flow'
import { ApiError } from '@/features/data/api'

import { checkInstructions, PaymentStopped, type PaymentInstructions } from './instructions'
import type { PaymentIntent } from './subscription-api'

export class AlreadyPaid extends Error {
  constructor() {
    super('this payment request is already paid')
    this.name = 'AlreadyPaid'
  }
}

export interface IntentDeps {
  wallet: string
  nowSec: () => number
  store: { get: (w: string) => string | null; set: (w: string, r: string) => void; clear: (w: string) => void }
  intent: (reference: string) => Promise<PaymentIntent>
  instructions: (reference: string | null) => Promise<unknown>
}

/** Keep a pending intent only while it has at least this long left (T-PD-10 F3: above a blockhash's lifetime). */
export const INTENT_MARGIN_SEC = TX_MARGIN_SEC

/** T-PD-14 P1.2: what the user reviewed, bound when they tapped Pay: the terms, plus the wallet and the cluster. */
export type PaySnapshot = PaymentInstructions & { wallet: string; cluster: string }

/**
 * T-PD-14 P1.2: just before building, the intent must still be pending and the live terms equal to the snapshot, with the
 * same wallet and cluster. Otherwise nothing is built: ShowAgain, and the screen returns to review.
 */
export function assertSnapshotLive(
  s: PaySnapshot,
  live: PaymentIntent,
  liveTerms: PaymentInstructions,
  now: { wallet: string; cluster: string },
): void {
  const same =
    now.wallet === s.wallet &&
    now.cluster === s.cluster &&
    live.status === 'pending' &&
    live.reference === s.reference &&
    live.expiresTs === s.referenceExpiresTs &&
    liveTerms.reference === s.reference &&
    liveTerms.amount === s.amount &&
    liveTerms.decimals === s.decimals &&
    liveTerms.mint === s.mint &&
    liveTerms.recipient === s.recipient &&
    liveTerms.recipientTokenAccount === s.recipientTokenAccount &&
    liveTerms.memo === s.memo &&
    liveTerms.referenceExpiresTs === s.referenceExpiresTs
  if (!same) throw new ShowAgain()
}

export async function resolveInstructions(d: IntentDeps): Promise<PaymentInstructions> {
  const saved = d.store.get(d.wallet)
  if (saved) {
    try {
      const intent = await d.intent(saved)
      if (intent.status === 'paid') throw new AlreadyPaid()
      if (intent.status === 'pending' && intent.expiresTs > d.nowSec() + INTENT_MARGIN_SEC) {
        const checked = await checkInstructions(await d.instructions(saved), { nowSec: d.nowSec(), wallet: d.wallet })
        if (checked.reference !== saved) throw new PaymentStopped('reference')
        return checked
      }
    } catch (e) {
      const gone =
        (e instanceof ApiError && e.code === 'PAYMENT_INTENT_UNKNOWN') || (e instanceof PaymentStopped && e.detail === 'expired')
      if (!gone) throw e
    }
    d.store.clear(d.wallet)
  }
  const checked = await checkInstructions(await d.instructions(null), { nowSec: d.nowSec(), wallet: d.wallet })
  d.store.set(d.wallet, checked.reference)
  return checked
}

/** POST /v1/subscription/verify carries the reference of the intent the payment paid (T-PD-05). */
export const verifyBody = (p: { signature: string; payment?: { reference: string } }) => {
  if (!p.payment?.reference) throw new PaymentStopped('reference')
  return { reference: p.payment.reference, signature: p.signature }
}
