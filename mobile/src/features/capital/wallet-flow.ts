// One wallet transaction from tap to backend record (T-PD-04): shared by the capital commitment and the 12 USDC payment.
// All side effects are injected, so the whole flow runs in unit tests. The screens map its statuses to the copy of
// PLAN_DIARY.md (e).4 and (f).3.
//
//   prepare (backend instructions, checked; a fresh blockhash; the built transaction, checked)
//   → the wallet signs (Mobile Wallet Adapter signTransactions; the app never holds a key)
//   → the returned bytes must be ours unchanged plus at most a compute budget or Lighthouse (T-PD-12), with one 64-byte
//     signature by the wallet over them that verifies (Ed25519)
//   → the signature (= the transaction id) is saved on the phone BEFORE sending
//   → sent once to Solana; never re-sent
//   → wait for finality of that signature, or for its blockhash to expire
//   → posted to the backend; the record is cleared only when the backend has recorded it.
//
// After a send has started, the flow never offers to build or sign again until the record is settled: "Check again"
// only re-reads the chain and re-asks the backend about the same signature.

import { type Address, getBase64EncodedWireTransaction, type Transaction } from '@solana/kit'

import { ApiError } from '@/features/data/api'
import { signatureToBase58, verifyWalletSignature, type SignatureVerifier } from '@/features/swap/signature'
import { mapWalletError } from '@/features/swap/wallet-errors'

import type { BuiltTransaction } from './memo-tx'
import type { CapitalDetail, PaymentDetail, PendingTx, PendingTxStore, TxKind } from './pending-tx'
import type { TxRpc } from './solana-rpc'
import { checkWalletReturn } from './wallet-return'

export type FlowStatus =
  | 'idle'
  | 'preparing'
  | 'awaiting-wallet'
  /** Cancelled or rejected in the wallet. Nothing was sent. */
  | 'declined'
  /** The wallet did not answer (not found, not authorised, failed). Nothing was sent. */
  | 'no-answer'
  /** Nothing was sent: see `notSent`. */
  | 'not-sent'
  /** Sent; waiting for Solana to make it final. */
  | 'sending'
  /** Final on Solana; asking the backend to record it. */
  | 'confirming'
  /** Sent, but not recorded yet (not final in time, or the backend or the network could not be reached). */
  | 'unconfirmed'
  /** T-PD-14 P1.1: Solana said final, the backend says not found or failed. Held: "Status not confirmed", Check again only. */
  | 'held'
  /** The backend refused it for good. */
  | 'refused'
  /** Its blockhash expired and it never landed: nothing happened on Solana and no fee was charged. */
  | 'expired'
  /** It landed but failed on Solana: the network fee was charged, nothing else happened. */
  | 'failed-on-chain'
  /** A saved record could not be read: whether anything was sent is not known. */
  | 'unknown'
  | 'done'

/** T-PD-10 F1: no 'rejected': a JSON-RPC error to send does not prove nothing was sent. */
export type NotSentReason = 'discarded' | 'expiring' | 'simulation' | 'storage' | 'wallet-changed'

export interface FlowState<R> {
  status: FlowStatus
  signature: string | null
  pending: PendingTx | null
  refusedCode: string | null
  notSent: NotSentReason | null
  /** T-PD-12: with 'discarded', what the wallet changed, in plain words (e.g. the program it added); null if not known. */
  walletChange: string | null
  /** T-PD-15: with 'simulation', the kind of error Solana's simulation gave (e.g. InstructionError). */
  simulationError: string | null
  prepareError: unknown
  /** T-PD-17 (a): what the user reviewed (fee and payee included), from the moment the wallet opens. */
  reviewed: Prepared['detail'] | null
  result: R | null
}

/**
 * T-PD-10 F3: an intent or a note is used only with at least this long left (seconds): above a blockhash's lifetime,
 * so what is sent lands before it expires. Checked when preparing and again when the wallet returns.
 */
export const TX_MARGIN_SEC = 300

/**
 * T-PD-10 F5/F8: the instructions or the note on screen are too close to their expiry to be used. They are never
 * replaced and signed unseen: preparing stops with this, the screen fetches the new ones and shows them.
 */
export class ShowAgain extends Error {
  constructor() {
    super('renewed before signing: show it first')
    this.name = 'ShowAgain'
  }
}

/** Throws ShowAgain unless what the screen shows has at least TX_MARGIN_SEC left. */
export function assertShownIsUsable(expiresTs: number, nowMs: number): void {
  if (expiresTs - nowMs / 1000 < TX_MARGIN_SEC) throw new ShowAgain()
}

export interface Prepared {
  built: BuiltTransaction
  detail: { capital?: CapitalDetail; payment?: PaymentDetail }
  /** When the intent or note expires (Unix seconds). With less than TX_MARGIN_SEC left after signing: not sent. */
  expiresTs?: number
}

export interface WalletTxFlowDeps<P, R> {
  kind: TxKind
  /** The wallet connected (and signed in) now, or null. */
  wallet(): string | null
  prepare(input: P, wallet: string): Promise<Prepared>
  sign(tx: Transaction): Promise<Transaction>
  verifySignature?: SignatureVerifier
  rpc: TxRpc
  store: PendingTxStore
  post(p: PendingTx): Promise<R>
  /** After a replay-type refusal (the answer to an earlier post was lost): the result if the backend already has it. */
  alreadyDone?(p: PendingTx, error: unknown): Promise<R | null>
  /** True for a refusal that asking again will not change. Default: none (everything is retried by "Check again"). */
  isPermanent?(error: unknown): boolean
  /**
   * T-PD-10 F1, the payment: the backend's own verdict in a refusal of `post`: 'not-found' (TX_NOT_FOUND) or 'failed'
   * (TX_FAILED), else null. When given, "expired" and "failed on chain" are never taken on the RPC endpoint's word: the
   * signature is posted first, and the record is cleared only when the backend agrees. Without it (the commitment, where
   * a second note costs only a fee) the endpoint's answer at confirmed or finalized decides.
   */
  backendVerdict?(error: unknown): 'not-found' | 'failed' | null
  /**
   * T-PD-17 (c): true when this record may have moved money (a paid restart, or one whose fee is not known; every
   * payment). Its refusal is never dismissed: the receipt stays, and only "Check again" is offered.
   */
  mayHaveMovedFunds?(p: PendingTx): boolean
  /**
   * T-PD-17 (c): the one-time id signed into this transaction (the commitment's nonce). Once submitted it is never
   * signed again, even after a refusal was dismissed: the screen must show a new note first.
   */
  submissionId?(detail: Prepared['detail']): string | null
  /**
   * T-PD-22: the journey in force that a refusal names (`current_journey` of the T-PD-21 answers), or null. Saved with
   * the refusal, so the screen never says an earlier journey continues when another receipt won.
   */
  refusedJourney?(error: unknown): number | null
  now(): number
  sleep(ms: number): Promise<void>
  /** How long to wait for finality before showing "sent, not confirmed yet". */
  finalityBudgetMs: number
  pollMs?: number
}

const INITIAL = {
  notSent: null,
  pending: null,
  prepareError: null,
  refusedCode: null,
  result: null,
  reviewed: null,
  signature: null,
  status: 'idle' as FlowStatus,
  simulationError: null,
  walletChange: null,
}

export type Finality = 'final' | 'failed' | 'expired' | 'pending'

/** Waits for one signature: final without error, failed, expired unlanded, or still pending when the budget runs out. */
export async function waitForFinality(
  rpc: TxRpc,
  tx: { signature: string; blockhash: string },
  opts: {
    budgetMs: number
    pollMs: number
    now: () => number
    sleep: (ms: number) => Promise<void>
    /** T-PD-17 (b): called when Solana first reports it confirmed without error (evidence of inclusion). */
    onLanded?: () => void
  },
): Promise<Finality> {
  const end = opts.now() + opts.budgetMs
  for (;;) {
    try {
      const s = await rpc.signatureStatus(tx.signature)
      if (s && s.err !== null && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized'))
        return 'failed'
      if (s?.confirmationStatus === 'finalized') return 'final'
      if (s?.confirmationStatus === 'confirmed' && s.err === null) opts.onLanded?.()
      if (!s && !(await rpc.isBlockhashValid(tx.blockhash))) {
        // No new block can include it now. Re-read once: it may have landed just before the blockhash expired.
        const again = await rpc.signatureStatus(tx.signature)
        if (!again) return 'expired'
        // T-PD-10 F1: an error status counts only at confirmed or finalized, here as above.
        if (again.err !== null && (again.confirmationStatus === 'confirmed' || again.confirmationStatus === 'finalized'))
          return 'failed'
        if (again.confirmationStatus === 'finalized') return 'final'
      }
    } catch {
      // an RPC hiccup is not an answer; keep waiting within the budget
    }
    if (opts.now() >= end) return 'pending'
    await opts.sleep(opts.pollMs)
  }
}

export function createWalletTxFlow<P, R>(deps: WalletTxFlowDeps<P, R>) {
  const verifySig = deps.verifySignature ?? verifyWalletSignature
  let state: FlowState<R> = { ...INITIAL }
  let busy = false
  const listeners = new Set<() => void>()

  function set(next: Partial<FlowState<R>>) {
    state = { ...state, ...next }
    listeners.forEach((l) => l())
  }

  /** The saved record for the connected wallet: shown, and blocks a new start. True when one exists. */
  function showSaved(): boolean {
    const w = deps.wallet()
    if (!w) return false
    const p = deps.store.load(deps.kind, w)
    if (p === null) return false
    if (p === 'unreadable') {
      set({ ...INITIAL, status: 'unknown' })
      return true
    }
    set({
      ...INITIAL,
      pending: p,
      refusedCode: p.refusedCode,
      signature: p.signature,
      status: p.stage === 'refused' ? 'refused' : 'unconfirmed',
    })
    return true
  }

  async function settle(input: PendingTx): Promise<void> {
    let p = input
    set({ pending: p, signature: p.signature, status: p.stage === 'final' ? 'confirming' : 'sending' })
    // T-PD-14 P1.1: once Solana said finalized, that evidence is kept: no later chain lookup is made or believed.
    const finality: Finality =
      p.stage === 'final'
        ? 'final'
        : await waitForFinality(deps.rpc, p, {
            budgetMs: deps.finalityBudgetMs,
            now: deps.now,
            // T-PD-17 (b): inclusion seen at confirmed is saved before any further I/O and never given up.
            onLanded: () => {
              if (p.stage !== 'sent') return
              p = { ...p, stage: 'landed' }
              try {
                deps.store.save(p)
              } catch {
                // the 'sent' record stays and still blocks a new signature; this session keeps the evidence
              }
              set({ pending: p })
            },
            pollMs: deps.pollMs ?? 2_000,
            sleep: deps.sleep,
          })
    if (finality === 'final' && p.stage !== 'final') {
      // Saved before any further I/O, so a restart retries only the identical verify.
      p = { ...p, stage: 'final' }
      try {
        deps.store.save(p)
      } catch {
        // T-PD-17 (b): the older record stays on the phone, unresolved: it still blocks a new signature, and no later
        // miss can clear it. This session keeps what it saw.
      }
      set({ pending: p })
    }
    // T-PD-17 (b): inclusion was seen (now or before a restart): no later miss or failure report clears it.
    const included = p.stage === 'landed' || p.stage === 'final'
    if (finality === 'failed' && !deps.backendVerdict && !included) {
      // Landed with an error at confirmed or finalized: positive evidence it ran and moved nothing but the fee.
      deps.store.clear(p.kind, p.wallet)
      set({ pending: null, status: 'failed-on-chain' })
      return
    }
    if (finality === 'expired' && !deps.backendVerdict) {
      // T-PD-17 (b): an expired blockhash plus a lookup miss does not prove it never landed. Kept, unresolved.
      set({ status: included ? 'held' : 'unconfirmed' })
      return
    }
    if (finality === 'pending') {
      set({ status: 'unconfirmed' })
      return
    }
    // Final on Solana; or (the payment) the endpoint says expired or failed, which the backend must confirm first.
    const gone = finality === 'expired' || finality === 'failed'
    set({ status: 'confirming' })
    try {
      const result = await deps.post(p)
      deps.store.clear(p.kind, p.wallet)
      set({ pending: null, refusedCode: null, result, status: 'done' })
    } catch (error) {
      const done = deps.alreadyDone ? await deps.alreadyDone(p, error).catch(() => null) : null
      const verdict = gone ? (deps.backendVerdict?.(error) ?? null) : null
      if (done !== null) {
        deps.store.clear(p.kind, p.wallet)
        set({ pending: null, refusedCode: null, result: done, status: 'done' })
      } else if (verdict === 'failed' && finality === 'failed' && !included) {
        // Both the endpoint and the backend, on its own endpoints, say it landed and failed: nothing was paid.
        // T-PD-17 (b): expiry plus TX_NOT_FOUND is two misses, not proof, so it no longer clears anything.
        deps.store.clear(p.kind, p.wallet)
        set({ pending: null, status: 'failed-on-chain' })
      } else if (included && deps.backendVerdict?.(error)) {
        // T-PD-14 P1.1, T-PD-17 (b): Solana showed it included, the backend says not found or failed. Held.
        set({ status: 'held' })
      } else if (gone) {
        // Not proven either way: the record stays, and "Check again" asks both again.
        set({ status: 'unconfirmed' })
      } else if (p.stage === 'final' && deps.backendVerdict?.(error)) {
        // T-PD-14 P1.1: Solana said final, the backend says not found or failed. Conflicting answers: held, never
        // downgraded, and nothing on screen leads to signing again.
        set({ status: 'held' })
      } else if (deps.isPermanent?.(error)) {
        const code = error instanceof ApiError ? error.code : 'REFUSED'
        const cj = deps.refusedJourney?.(error) ?? null
        const refused: PendingTx = { ...p, refusedCode: code, stage: 'refused', ...(cj !== null ? { refusedJourney: cj } : {}) }
        deps.store.save(refused)
        set({ pending: refused, refusedCode: code, status: 'refused' })
      } else {
        set({ status: 'unconfirmed' })
      }
    }
  }

  /**
   * T-PD-14 P1.1: "Check again" on a saved refusal asks the backend again with the identical body, and nothing else.
   * Recorded → done. Anything else → the refusal and its signature stay, until dismissRefused().
   */
  async function recheckRefused(p: PendingTx): Promise<void> {
    set({ pending: p, refusedCode: p.refusedCode, signature: p.signature, status: 'confirming' })
    try {
      const result = await deps.post(p)
      deps.store.clear(p.kind, p.wallet)
      set({ pending: null, refusedCode: null, result, status: 'done' })
    } catch (error) {
      const done = deps.alreadyDone ? await deps.alreadyDone(p, error).catch(() => null) : null
      if (done !== null) {
        deps.store.clear(p.kind, p.wallet)
        set({ pending: null, refusedCode: null, result: done, status: 'done' })
      } else {
        // T-PD-22: a newer answer may name a newer journey in force; the receipt itself is unchanged.
        const cj = deps.refusedJourney?.(error) ?? null
        if (cj !== null && cj !== p.refusedJourney) {
          const next: PendingTx = { ...p, refusedJourney: cj }
          try {
            deps.store.save(next)
          } catch {
            // the saved refusal stays as it was; this session shows the newer journey
          }
          set({ pending: next, status: 'refused' })
        } else set({ status: 'refused' })
      }
    }
  }

  async function start(input: P): Promise<void> {
    if (busy) return
    busy = true
    try {
      if (showSaved()) return
      const wallet = deps.wallet()
      if (!wallet) {
        set({ ...INITIAL, prepareError: new ApiError(401, 'UNAUTHORIZED', 'Sign in with your wallet first.') })
        return
      }
      set({ ...INITIAL, status: 'preparing' })
      let prepared: Prepared
      try {
        prepared = await deps.prepare(input, wallet)
      } catch (error) {
        set({ ...INITIAL, prepareError: error })
        return
      }
      const { built } = prepared
      // T-PD-17 (c): never sign a nonce that was already submitted (a cached note after a dismissed refusal).
      const sid = deps.submissionId?.(prepared.detail) ?? null
      if (sid !== null && deps.store.wasSubmitted?.(deps.kind, wallet, sid)) {
        set({ ...INITIAL, prepareError: new ShowAgain() })
        return
      }
      // T-PD-15: simulate it ourselves first (Phantom's advice). A transaction that would fail is never shown to the
      // wallet, which would block it as one it cannot simulate. An unreadable answer does not block: the wallet checks.
      if (deps.rpc.simulate) {
        const sim = await deps.rpc.simulate(getBase64EncodedWireTransaction(built.transaction)).catch(() => null)
        if (sim && sim.err !== null) {
          set({ notSent: 'simulation', reviewed: null, simulationError: sim.err, status: 'not-sent' })
          return
        }
      }
      set({ reviewed: prepared.detail, status: 'awaiting-wallet' })

      let signed: Transaction
      try {
        signed = await deps.sign(built.transaction)
      } catch (error) {
        const e = mapWalletError(error)
        set({ reviewed: null, status: e.code === 'DECLINED' ? 'declined' : 'no-answer' })
        return
      }

      // The wallet returned bytes. T-PD-12: nothing leaves the phone unless they are ours, unchanged, plus at most what
      // a wallet may add (wallet-return.ts), and signed by the wallet over exactly those bytes.
      const returned = new Uint8Array(signed.messageBytes)
      const walletChange = checkWalletReturn(built.messageBytes, returned, wallet)
      const sig = signed.signatures?.[wallet as Address]
      const slots = Object.keys(signed.signatures ?? {})
      const ok =
        walletChange === null &&
        slots.length === 1 &&
        slots[0] === wallet &&
        sig instanceof Uint8Array &&
        sig.length === 64 &&
        (await verifySig(wallet, returned, sig))
      if (!ok) {
        set({ notSent: 'discarded', reviewed: null, status: 'not-sent', walletChange })
        return
      }
      if (deps.wallet() !== wallet) {
        set({ notSent: 'wallet-changed', reviewed: null, status: 'not-sent' })
        return
      }
      // T-PD-10 F3: a slow approval may leave too little time for it to land before the intent or note expires.
      if (prepared.expiresTs !== undefined && prepared.expiresTs - deps.now() / 1000 < TX_MARGIN_SEC) {
        set({ notSent: 'expiring', reviewed: null, status: 'not-sent' })
        return
      }

      const pending: PendingTx = {
        blockhash: built.blockhash,
        createdAtMs: deps.now(),
        kind: deps.kind,
        refusedCode: null,
        signature: signatureToBase58(sig),
        stage: 'sent',
        wallet,
        ...prepared.detail,
      }
      try {
        deps.store.save(pending)
        if (sid !== null) deps.store.markSubmitted?.(deps.kind, wallet, sid)
      } catch {
        set({ notSent: 'storage', reviewed: null, status: 'not-sent' })
        return
      }
      set({ pending, signature: pending.signature, status: 'sending' })

      try {
        const echoed = await deps.rpc.sendTransaction(getBase64EncodedWireTransaction(signed))
        if (echoed !== pending.signature) {
          // The node answered with another id: we cannot tell. Keep the record and reconcile our own signature.
        }
      } catch {
        // T-PD-10 F1: a network failure, or a JSON-RPC error (RpcRejected), means it may have gone out. The record stays
        // and finality decides (for the payment, with the backend's agreement).
      }
      await settle(pending)
    } finally {
      busy = false
    }
  }

  async function checkAgain(): Promise<void> {
    if (busy) return
    busy = true
    try {
      const w = deps.wallet()
      const p = w ? deps.store.load(deps.kind, w) : null
      if (p === null) {
        set({ ...INITIAL })
        return
      }
      if (p === 'unreadable') {
        set({ ...INITIAL, status: 'unknown' })
        return
      }
      if (p.stage === 'refused') await recheckRefused(p)
      else await settle(p)
    } finally {
      busy = false
    }
  }

  /**
   * Leaves the state shown. Never clears a saved record: not a refused one (T-PD-10 F2/F6), and since T-PD-17 (b) not an
   * unreadable one either (it may stand for a send; it still blocks a new signature). Never while one is in flight.
   */
  function forget(): void {
    if (busy) return
    set({ ...INITIAL })
  }

  /**
   * T-PD-10 F2: the user removes a refused record, and its signature, on purpose. Nothing else clears it. T-PD-17 (c):
   * never one that may have moved money: that receipt stays until the backend records it.
   */
  function dismissRefused(): void {
    if (busy) return
    const w = deps.wallet()
    const p = w ? deps.store.load(deps.kind, w) : null
    if (w && p !== null && p !== 'unreadable' && p.stage === 'refused' && !deps.mayHaveMovedFunds?.(p))
      deps.store.clear(deps.kind, w)
    if (!showSaved()) set({ ...INITIAL })
  }

  /**
   * T-PD-17 (b): the user's explicit "I have checked my wallet: nothing was sent" on an unreadable record. Clears only a
   * record that cannot be read; never a readable one.
   */
  function clearUnreadable(): void {
    if (busy) return
    const w = deps.wallet()
    if (w && deps.store.load(deps.kind, w) === 'unreadable') deps.store.clear(deps.kind, w)
    if (!showSaved()) set({ ...INITIAL })
  }

  /** Shows the saved record (after a restart or navigation); otherwise starts clean. Never while one is in flight. */
  function resume(): void {
    if (busy) return
    if (!showSaved()) set({ ...INITIAL })
  }

  return {
    checkAgain,
    clearUnreadable,
    dismissRefused,
    forget,
    getState: () => state,
    resume,
    start,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

export type WalletTxFlow<P, R> = ReturnType<typeof createWalletTxFlow<P, R>>
