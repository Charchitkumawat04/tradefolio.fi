// What the commitment screen shows in each state (PLAN_DIARY.md (f).3, and (j).3 for the kill switch). Pure, so every
// state's words are tested. Copy marked NEW is not in the design document and is listed in the T-PD-04 handoff for DL.

import type { CapitalDetail } from './pending-tx'
import type { FlowStatus, NotSentReason } from './wallet-flow'

export interface CommitView {
  /** A banner above the button. */
  banner: { kind: 'warning' | 'error'; title: string; body: string } | null
  /** The field and the note cannot be changed. */
  locked: boolean
  /** The commit button shows (it may still be disabled). */
  button: boolean
  /** The button shows its spinner. */
  busy: boolean
  /** A line under the button while the wallet is open. */
  underButton: string | null
  /** In place of the button: a spinner and this line. */
  waiting: string | null
  /** In place of the button: "Written, not recorded yet" with Check again (state 8). */
  notRecorded: { title: string; body: string } | null
  /** NEW: the backend refused the note for good. */
  refused: { title: string; body: string } | null
  /**
   * T-PD-17 (c): the one action under `refused`. 'check-again' for anything that may have moved money (a paid restart,
   * or one whose fee is not known) and for an unreadable record; 'start-again' only for a verified free note.
   */
  refusedAction: 'check-again' | 'start-again' | null
  done: boolean
}

const BASE: CommitView = {
  banner: null,
  busy: false,
  button: true,
  done: false,
  locked: false,
  notRecorded: null,
  refused: null,
  refusedAction: null,
  underButton: null,
  waiting: null,
}

/** T-PD-13: the restart fee's words on the commitment screen (journey 2 and later, when the note carries the fee). */
export function restartCopy(ctx: { journey: number; to: string }) {
  return {
    button: `Pay 5 USDC and start journey ${ctx.journey}`,
    feeLine: { k: 'Restart fee', v: `5 USDC, to tradefolio.fi · ${ctx.to}` },
    // T-PD-18: no "Nothing else": the SOL network fee and any deposit are listed beside it.
    moneySent: '5 USDC, the restart fee, to tradefolio.fi.',
    under: 'One payment per restart. Your first journey was free.',
  }
}

/** T-PD-13: the kill switch's checkbox names the fee. `n` is the journey that ends. */
export function killSwitchConsent(n: number): string {
  return `I end journey ${n}. It stays in my history. I pay 5 USDC to start journey ${n + 1}.`
}

/** T-PD-13: the server asked for any other fee: refused before the wallet opens. */
export function restartFeeRefusedText(endsJourney: number): string {
  return `tradefolio.fi asked for a restart fee other than 5 USDC, so your wallet was not opened. Nothing was paid. Journey ${endsJourney} continues.`
}

/**
 * T-PD-17 (a): what the transaction pays, from the best evidence. The terms saved with the reviewed or sent note win
 * (they survive approval and a cold resume); then a note that is ready for exactly the amount on screen; otherwise not
 * known. Free is only ever a verified free note (or a first journey, which never carries a fee). Missing data is never
 * read as free.
 */
export type FeeTerms = { kind: 'paid'; recipient: string } | { kind: 'free' } | { kind: 'unknown' }

export function feeTerms(a: {
  endsJourney: number | null
  saved: CapitalDetail | null | undefined
  noteReady: boolean
  noteFee: { recipient: string } | null | undefined
}): FeeTerms {
  if (a.saved) {
    if (a.saved.restartFee) return { kind: 'paid', recipient: a.saved.restartFee.recipient }
    if (a.saved.restartFee === null) return { kind: 'free' }
    return a.saved.endsJourney === null ? { kind: 'free' } : { kind: 'unknown' }
  }
  if (a.noteReady) return a.noteFee ? { kind: 'paid', recipient: a.noteFee.recipient } : { kind: 'free' }
  return { kind: 'unknown' }
}

/**
 * T-PD-18: which saved terms count. A pending record always does (a receipt, cold resume). The reviewed terms only for
 * the approval in flight; once it ended unsent, the editable form shows its one current quote instead.
 */
export function savedTerms(f: {
  status: FlowStatus
  pending: CapitalDetail | null | undefined
  reviewed: CapitalDetail | null | undefined
}): CapitalDetail | null {
  if (f.pending) return f.pending
  return f.status === 'preparing' || f.status === 'awaiting-wallet' ? (f.reviewed ?? null) : null
}

/** T-PD-18: the commit button, from the same terms as the lines above it. Never "Commit $0.00". */
export function commitLabel(t: FeeTerms, ctx: { amount: string | null; endsJourney: number | null; journey: number }): string {
  if (ctx.amount === null) return 'Enter paper capital'
  if (t.kind === 'paid') return restartCopy({ journey: ctx.journey, to: '' }).button
  if (t.kind === 'unknown') return ctx.endsJourney === null ? 'Checking the note…' : 'Checking restart fee…'
  return ctx.endsJourney === null ? `Commit ${ctx.amount}` : `End journey ${ctx.endsJourney} and commit ${ctx.amount}`
}

/** The "Money sent" line of "What you will approve". */
export function moneySentText(t: FeeTerms, ctx: { amountEntered: boolean; endsJourney: number | null; journey: number }): string {
  if (t.kind === 'paid') return restartCopy({ journey: ctx.journey, to: '' }).moneySent
  if (t.kind === 'free') return 'None, to anyone'
  if (ctx.endsJourney === null) return 'Checking the note…'
  return ctx.amountEntered ? 'Checking restart fee…' : 'Enter paper capital to check the restart fee.'
}

const UNDER_WALLET: Record<FeeTerms['kind'], string> = {
  free: 'Approve the note in your wallet. It sends no money.',
  paid: 'Review 5 USDC to tradefolio.fi in your wallet. SOL charges also apply.',
  unknown: 'Approve in your wallet only what it shows. Check the amount there.',
}

/** T-PD-22: answers that may follow another receipt's win; without `current_journey` they prove nothing about it. */
const RACE_CODES = new Set(['RESTART_FEE_UNMATCHED', 'CAPITAL_ALREADY_COMMITTED', 'CAPITAL_NONCE_USED', 'TX_ALREADY_USED'])

/**
 * T-PD-22: the journey sentence after a refusal or a hold. The journey the server names wins; "Journey n continues"
 * only when it says so, or when nothing suggests another receipt won. Null: say nothing about the journey.
 */
export function journeyNowLine(current: number | null, ended: number | null, code: string | null): string | null {
  if (current !== null) return current === ended ? `Journey ${current} continues.` : `Journey ${current} is your current journey.`
  if (code !== null && RACE_CODES.has(code)) return null
  return ended === null ? null : `Journey ${ended} continues.`
}

/** T-PD-22: the journey words of a refused free note; a first note that lost a race says nothing it cannot know. */
function freeRefusalJourney(current: number | null, ended: number | null, code: string | null): string {
  const line = journeyNowLine(current, ended, code)
  if (line) return `${line} `
  return ended === null && current === null && !(code !== null && RACE_CODES.has(code)) ? 'Your paper capital is not set. ' : ''
}

const withJourney = (body: string, line: string | null) => (line ? `${body} ${line}` : body)

/**
 * T-PD-22: the challenge answered 409 RESTART_FEE_UNMATCHED: a restart fee from this wallet was received and is held
 * for support. The same receipt state as a held commit: no quote, no pay button, Check again only. No refund promise.
 */
export function heldRestartView(h: { signature: string | null; currentJourney: number | null; ended: number | null }) {
  return {
    body: withJourney(
      h.signature
        ? 'tradefolio.fi received a restart fee from this wallet and has not matched it to a journey yet. Keep the transaction below: it is your receipt. Check again later, or contact support with it.'
        : 'tradefolio.fi received a restart fee from this wallet and has not matched it to a journey yet. Check again later, or contact support with this wallet address.',
      journeyNowLine(h.currentJourney, h.ended, 'RESTART_FEE_UNMATCHED'),
    ),
    title: 'Restart not recorded. Do not pay again.',
  }
}

export function commitView(
  s: { status: FlowStatus; notSent: NotSentReason | null; refusedCode: string | null; walletChange?: string | null },
  ctx: { endsJourney: number | null; fee?: FeeTerms['kind']; currentJourney?: number | null },
): CommitView {
  const n = ctx.endsJourney
  // T-PD-17 (a): a first journey never carries a fee; a restart is not known until its terms are.
  const fee = ctx.fee ?? (n === null ? 'free' : 'unknown')
  // The end of every "not committed" body: (f).3 for a first commitment, (j).3 for the kill switch.
  const tail = n === null ? 'Nothing was written and your paper capital is not set.' : `Nothing was written. Journey ${n} continues.`
  const notCommitted = (lead: string): CommitView => ({
    ...BASE,
    banner: { body: `${lead} ${tail}`, kind: 'warning', title: 'Not committed' },
  })
  switch (s.status) {
    case 'idle':
      return BASE
    case 'preparing':
      return { ...BASE, busy: true, locked: true }
    case 'awaiting-wallet':
      return { ...BASE, busy: true, locked: true, underButton: UNDER_WALLET[fee] }
    case 'declined':
      return notCommitted('You cancelled in your wallet.')
    case 'no-answer':
      return notCommitted('Your wallet did not answer.')
    case 'not-sent':
      if (s.notSent === 'discarded')
        return notCommitted(
          s.walletChange // T-PD-12: what the wallet changed, so a refusal can be diagnosed on the phone
            ? `Your wallet changed this note before signing: ${s.walletChange}. It was not sent.`
            : 'Your wallet returned something other than this note, so it was not sent.',
        ) // NEW
      if (s.notSent === 'wallet-changed') return notCommitted('Your wallet changed while it was open, so the note was not sent.') // NEW
      if (s.notSent === 'expiring') return notCommitted('The note was about to expire, so it was not sent.') // NEW, T-PD-10 F3
      if (s.notSent === 'simulation')
        return notCommitted("Solana's check of this note failed before your wallet was opened, so it was not sent.") // NEW, T-PD-15
      return notCommitted('The note could not be saved safely on this phone, so it was not sent.') // NEW
    case 'sending':
    case 'confirming':
      return { ...BASE, button: false, locked: true, waiting: 'Written. Waiting for Solana to confirm it.' }
    case 'unconfirmed':
      return {
        ...BASE,
        button: false,
        locked: true,
        notRecorded: {
          body:
            n === null
              ? 'The note is on Solana, but we could not record it yet. Do not commit again.'
              : `The note is on Solana, but we could not record it yet. Do not commit again. Journey ${n} stays open until it is recorded.`,
          title: 'Written, not recorded yet',
        },
      }
    case 'held':
      // T-PD-14 P1.1: Solana said final; tradefolio.fi has not confirmed it. Check again only.
      return {
        ...BASE,
        button: false,
        locked: true,
        notRecorded: {
          body: 'Solana shows the note as written, but tradefolio.fi has not confirmed it yet. Do not commit again. Check again later.',
          title: 'Status not confirmed',
        },
      }
    case 'refused':
      if (fee !== 'free')
        // T-PD-17 (c): the 5 USDC may have moved. Keep the receipt; Check again only; never a new note.
        return {
          ...BASE,
          button: false,
          locked: true,
          refused: {
            body: withJourney(
              'tradefolio.fi has not recorded this restart. Keep the transaction below: it is your receipt. Check again later, or contact support with it.',
              journeyNowLine(ctx.currentJourney ?? null, n, s.refusedCode),
            ),
            title: 'Restart not recorded. Do not pay again.',
          },
          refusedAction: 'check-again',
        }
      return {
        ...BASE,
        button: false,
        locked: true,
        // NEW: no state in (f).3 covers a permanent refusal by the backend.
        refused: {
          // The backend's code is never shown: a plain sentence for every refusal (T-PD-07 part 3).
          // T-PD-10 F7: TX_VERSION_UNSUPPORTED has its own plain sentence; no code is ever shown.
          body: `tradefolio.fi could not accept this note${
            s.refusedCode === 'TX_VERSION_UNSUPPORTED'
              ? ': your wallet built a kind of transaction our server cannot check yet'
              : ''
          }. ${freeRefusalJourney(ctx.currentJourney ?? null, n, s.refusedCode)}You can start again with a new note.`,
          title: 'Not recorded',
        },
        refusedAction: 'start-again',
      }
    case 'expired':
      // We know it expired unlanded, so no fee was charged: the last sentence of state 9 applies.
      return {
        ...BASE,
        banner: {
          body:
            n === null
              ? 'Solana did not confirm the note in time, so your paper capital is not set. You paid no fee for it.'
              : `Solana did not confirm the note in time. Nothing was written. Journey ${n} continues. You paid no fee for it.`,
          kind: 'warning',
          title: 'Not committed',
        },
      }
    case 'failed-on-chain':
      // NEW: it landed and failed, so Solana kept its fee.
      return notCommitted('Solana did not carry out the note. It charged its network fee.')
    case 'unknown':
      // NEW: the saved record of a note could not be read.
      return {
        ...BASE,
        button: false,
        locked: true,
        refused: {
          body: 'We could not tell whether your wallet wrote the note. Look at its recent activity before you commit again.',
          title: 'Check your wallet first',
        },
        refusedAction: 'check-again',
      }
    case 'done':
      return { ...BASE, button: false, done: true, locked: true }
  }
}
