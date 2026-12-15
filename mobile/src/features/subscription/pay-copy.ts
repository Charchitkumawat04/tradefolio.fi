// What the pay screen shows (PLAN_DIARY.md (e).3 and (e).4). Pure, so every state's words are tested. Copy marked NEW
// is not in the design document and is listed in the T-PD-04 handoff for DL.

import type { PendingTx } from '@/features/capital/pending-tx'
import type { FlowStatus, NotSentReason } from '@/features/capital/wallet-flow'

export type PayAction =
  | 'try-again'
  | 'not-now'
  | 'check-again'
  | 'checked-nothing-sent'
  | 'continue'
  | 'dismiss-refused'
  | 'show-renewed'

/**
 * What each action does. T-PD-14 P1.2: "Try again" and "Show it" go back to the review form (fresh instructions,
 * mainnet, balance and deposit checks); no action signs directly.
 */
export function payStep(
  a: PayAction,
): 'review' | 'check-again' | 'forget' | 'clear-unreadable' | 'dismiss-refused' | 'leave' | 'continue' {
  switch (a) {
    case 'try-again':
    case 'show-renewed':
      return 'review'
    case 'check-again':
      return 'check-again'
    case 'checked-nothing-sent':
      // T-PD-17 (b): the user's explicit check clears an unreadable record, and nothing else does.
      return 'clear-unreadable'
    case 'dismiss-refused':
      return 'dismiss-refused'
    case 'not-now':
      return 'leave'
    case 'continue':
      return 'continue'
  }
}

export interface PayView {
  /** The pay screen itself (no attempt yet). */
  form: boolean
  title: string
  body: string
  /** Show the transaction row. */
  signature: boolean
  spinner: boolean
  primary: { label: string; action: PayAction } | null
  secondary: { label: string; action: PayAction } | null
  text: { label: string; action: PayAction } | null
}

const NOTHING = 'Nothing was sent and nothing was charged.'

/**
 * T-PD-10 F2: a refused payment kept on this phone, for "Plan and diary". Shown until the user removes it on purpose;
 * null when there is none (or the record cannot be read, which the pay screen itself handles).
 */
export function keptRefusal(
  p: PendingTx | 'unreadable' | null,
): { title: string; body: string; signature: string } | null {
  if (p === null || p === 'unreadable' || p.stage !== 'refused') return null
  return {
    body: `We could not accept this payment: ${refusalReason(p.refusedCode)}. Nothing is unlocked. Do not pay again. Keep the transaction signature below.`,
    signature: p.signature,
    title: 'Payment not accepted',
  }
}

/** The backend's reason in plain words. Its own text is never shown (review A09); these are ours, per code. */
export function refusalReason(code: string | null): string {
  switch (code) {
    case 'AMOUNT_TOO_LOW':
      return 'the amount was lower than the price'
    case 'WRONG_TOKEN':
      return 'it was not paid in USDC'
    case 'WRONG_RECIPIENT':
      return "it was not paid into tradefolio.fi's USDC account"
    case 'WRONG_PAYER':
      return 'it was not paid from this wallet'
    case 'REFERENCE_MISSING':
      return "it did not carry this payment's reference"
    case 'REFERENCE_EXPIRED':
      return 'it arrived after this payment request had expired'
    case 'REFERENCE_ALREADY_PAID':
      return 'this payment request had already been paid by another transaction'
    case 'TX_TOO_OLD':
      return 'it is too old to be checked'
    case 'TX_FAILED':
      return 'Solana did not carry it out'
    case 'AMBIGUOUS_PAYMENT':
      return 'the transaction held more than one payment'
    case 'TRANSFER_NOT_TOP_LEVEL':
      return 'the payment was made through another program'
    case 'TX_VERSION_UNSUPPORTED':
      return 'your wallet built a kind of transaction our server cannot check yet'
    default:
      // A code this app does not know: a plain sentence, never the code (T-PD-07 part 3).
      return 'our server could not verify it'
  }
}

const base = (title: string, body: string): PayView => ({
  body,
  form: false,
  primary: null,
  secondary: null,
  signature: false,
  spinner: false,
  text: null,
  title,
})

export function payView(
  s: {
    status: FlowStatus
    notSent: NotSentReason | null
    /** T-PD-12: with 'discarded', what the wallet changed, in plain words. */
    walletChange?: string | null
    refusedCode: string | null
    prepareFailed: boolean
    /** T-PD-10 F5: the instructions on screen had to be renewed before signing; they are shown again first. */
    prepareRenewed?: boolean
  },
  ctx: { price: string; to: string; until: string; hasPlan: boolean },
): PayView {
  const notSent = (lead: string): PayView => ({
    ...base('Payment not sent', `${lead} ${NOTHING}`),
    primary: { action: 'try-again', label: 'Try again' },
  })
  switch (s.status) {
    case 'idle':
    case 'preparing':
      if (s.prepareRenewed && s.status === 'idle')
        return {
          ...base('Check the payment again', 'The payment request was renewed. Nothing was sent. Check it, then pay.'),
          primary: { action: 'show-renewed', label: 'Show it' },
        }
      if (s.prepareFailed && s.status === 'idle') return notSent('Could not reach Solana. Check your connection.')
      return { ...base('', ''), form: true }
    case 'awaiting-wallet':
      return { ...base('Approve in your wallet', `Check that it shows ${ctx.price} to ${ctx.to}, then approve.`), spinner: true }
    case 'declined':
      return {
        ...base('Payment cancelled', NOTHING),
        primary: { action: 'try-again', label: 'Try again' },
        text: { action: 'not-now', label: 'Not now' },
      }
    case 'no-answer':
      return notSent('Your wallet did not answer.')
    case 'not-sent':
      if (s.notSent === 'simulation')
        return notSent("Solana's check of this payment failed before your wallet was opened, so it was not sent.") // NEW, T-PD-15
      if (s.notSent === 'discarded')
        return notSent(
          s.walletChange // T-PD-12
            ? `Your wallet changed this payment before signing: ${s.walletChange}. It was not sent.`
            : 'Your wallet returned something other than this payment, so it was not sent.',
        ) // NEW
      if (s.notSent === 'wallet-changed') return notSent('Your wallet changed while it was open, so the payment was not sent.') // NEW
      if (s.notSent === 'expiring') return notSent('The payment request was about to expire, so the payment was not sent.') // NEW, T-PD-10 F3
      return notSent('The payment could not be saved safely on this phone, so it was not sent.') // NEW
    case 'expired':
      // T-PD-10 F1: shown only after the backend, on its own endpoints, also found no such transaction.
      return notSent('Solana did not take the payment in time.') // NEW: its blockhash expired, so it can never land
    case 'failed-on-chain':
      // NEW: it landed and failed; no USDC moved, Solana kept its fee.
      return {
        ...base('Payment not sent', 'Solana did not carry out the payment, so no USDC was sent. Solana kept its network fee.'),
        primary: { action: 'try-again', label: 'Try again' },
      }
    case 'sending':
    case 'confirming':
      return {
        ...base(
          'Payment sent',
          'Waiting for Solana to make it final. This usually takes under a minute. Nothing more to do.',
        ),
        signature: true,
        spinner: true,
      }
    case 'unconfirmed':
      return {
        ...base(
          'Sent, not confirmed yet',
          'Your payment was sent, but we could not confirm it, so nothing is unlocked yet. Do not pay again. Check again in a minute.',
        ),
        primary: { action: 'check-again', label: 'Check again' },
        signature: true,
      }
    case 'held':
      // T-PD-14 P1.1: Solana said final; tradefolio.fi has not confirmed it. Never "nothing was charged", never "pay".
      return {
        ...base(
          'Status not confirmed',
          'Solana shows this payment as complete, but tradefolio.fi has not confirmed it yet. Do not pay again. Keep the transaction signature below and check again later.',
        ),
        primary: { action: 'check-again', label: 'Check again' },
        signature: true,
      }
    case 'refused':
      return {
        ...base(
          'Payment not accepted',
          `We could not accept this payment: ${refusalReason(s.refusedCode)}. Nothing is unlocked. Do not pay again. Keep the transaction signature below.`,
        ),
        primary: { action: 'check-again', label: 'Check again' },
        signature: true,
        // T-PD-17 (c): the 12 USDC may have moved, so the receipt is never removed from this phone: Check again only.
      }
    case 'unknown':
      return {
        ...base(
          'Check your wallet first',
          // T-PD-14 P2.3: the details only when both are known; never a sentence with blanks.
          ctx.price && ctx.to
            ? `We could not tell whether your wallet sent the payment. Look at its recent activity before you try again. If it shows ${ctx.price} to ${ctx.to}, do not pay again.`
            : 'We could not tell whether your wallet sent the payment. Look at its recent activity before you try again. If it shows a payment to tradefolio.fi, do not pay again.',
        ),
        secondary: { action: 'checked-nothing-sent', label: 'I have checked: nothing was sent' },
      }
    case 'done':
      return {
        ...base('Paid', `You have My plan, the check and the diary until ${ctx.until}. Nothing renews by itself.`),
        primary: { action: 'continue', label: ctx.hasPlan ? 'Open my diary' : 'Write my plan' },
      }
  }
}

/** Lamports as SOL, exact, without trailing zeros ("0.00203928"). */
function solText(lamports: bigint): string {
  const whole = lamports / 1_000_000_000n
  const frac = (lamports % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : `${whole}`
}

/**
 * T-PD-10 F4: when the recipient's USDC account does not exist, the payment also opens it, and the payer funds it once.
 * That deposit is named with its amount, on its own line, never as part of the network fee.
 */
export function depositLine(depositLamports: bigint): { k: string; v: string } | null {
  if (depositLamports <= 0n) return null
  return { k: 'One-time account deposit', v: `${solText(depositLamports)} SOL, to open tradefolio.fi's USDC account` }
}

/** (e).3: why the pay button is disabled, as warning banner titles, USDC first. */
export function payBlockers(b: {
  usdc: bigint | null
  lamports: bigint | null
  needLamports: bigint
  /** T-PD-10 F4: the one-time account deposit inside needLamports (0 when the account exists). */
  depositLamports?: bigint
  amount: bigint
  usdcText: string | null
  price: string
}): { usdc: string | null; sol: string | null; unreadable: boolean } {
  if (b.usdc === null || b.lamports === null) return { sol: null, unreadable: true, usdc: null }
  const forWhat = (b.depositLamports ?? 0n) > 0n ? "Solana's network fee and the one-time account deposit" : "Solana's network fee"
  return {
    sol: b.lamports < b.needLamports ? `Your wallet has too little SOL for ${forWhat}.` : null,
    unreadable: false,
    usdc: b.usdc < b.amount ? `You have ${b.usdcText ?? '0.00 USDC'}. This needs ${b.price}.` : null,
  }
}
