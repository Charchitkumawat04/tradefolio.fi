// A wallet transaction that may have been sent (T-PD-04: the capital commitment and the payment). Its identity (the
// signature derived from the wallet's own signature, and the blockhash) is saved on the phone BEFORE it is sent, and
// kept until the backend has recorded it or refused it for good, so closing the app never loses a payment or a note
// that is on Solana. One record per kind and wallet. An unreadable record is reported, never silently dropped.
// No transaction bytes, keys or secrets are stored. Pure; no React imports.

export type TxKind = 'capital' | 'payment'

export interface CapitalDetail {
  nonce: string
  journey: number
  amountMicroUsd: number
  /** The journey a kill switch ends, or null for a first commitment. */
  endsJourney: number | null
  /**
   * T-PD-17 (a): the fee and payee the user reviewed, kept through approval and a cold resume. null: the note was a
   * verified free one. Absent: a record from before T-PD-17 (the fee is not known on this phone).
   */
  restartFee?: { units: string; recipient: string } | null
  /** T-PD-37: the signing reservation's id for a paid restart; the commit carries it. Absent for older records. */
  attemptId?: string
}

export interface PaymentDetail {
  /** As shown to the user before signing ("12.00"), from the backend's instructions. */
  amountDisplay: string
  tokenSymbol: string
  recipient: string
  /** The intent this payment pays (T-PD-05): sent with the verify, and looked up by "Check again". */
  reference: string
}

export interface PendingTx {
  kind: TxKind
  wallet: string
  signature: string
  blockhash: string
  createdAtMs: number
  /**
   * 'sent': not yet recorded by the backend. 'final' (T-PD-14 P1.1): Solana reported it finalized; only the identical
   * verify is retried and no later lookup downgrades it. 'refused': the backend refused it for good (kept so it is shown).
   * 'landed' (T-PD-17 b): Solana reported it confirmed without error, not yet finalized; kept as evidence of inclusion,
   * so no later miss can clear it.
   */
  stage: 'sent' | 'landed' | 'final' | 'refused'
  refusedCode: string | null
  /** T-PD-22: the journey in force named by the refusal (`current_journey`); absent when the answer named none. */
  refusedJourney?: number
  capital?: CapitalDetail
  payment?: PaymentDetail
}

export interface PendingTxStore {
  load(kind: TxKind, wallet: string): PendingTx | null | 'unreadable'
  save(p: PendingTx): void
  clear(kind: TxKind, wallet: string): void
  /** T-PD-17 (c): remembers a one-time id (the commitment's nonce) as submitted. Throws when it cannot be saved. */
  markSubmitted?(kind: TxKind, wallet: string, id: string): void
  /** T-PD-17 (c): true when the id was submitted before. An unreadable list is reset (see the store). */
  wasSubmitted?(kind: TxKind, wallet: string, id: string): boolean
}

export interface StringKv {
  getString(key: string): string | undefined
  set(key: string, value: string): void
  remove(key: string): void
}

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,90}$/
const CODE = /^[A-Z][A-Z0-9_]{0,63}$/

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)

function parseCapital(v: unknown): CapitalDetail | undefined | null {
  if (v === undefined) return undefined
  const c = v as Record<string, unknown>
  if (
    typeof c === 'object' &&
    c !== null &&
    typeof c.nonce === 'string' &&
    /^[0-9a-zA-Z]{8,64}$/.test(c.nonce) &&
    isInt(c.journey) &&
    c.journey >= 1 &&
    isInt(c.amountMicroUsd) &&
    c.amountMicroUsd > 0 &&
    (c.endsJourney === null || (isInt(c.endsJourney) && c.endsJourney >= 1))
  ) {
    if ('attemptId' in c && !(typeof c.attemptId === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(c.attemptId))) return null
    const out: CapitalDetail = {
      amountMicroUsd: c.amountMicroUsd,
      endsJourney: c.endsJourney,
      journey: c.journey,
      nonce: c.nonce,
      ...(typeof c.attemptId === 'string' ? { attemptId: c.attemptId } : {}),
    }
    if (!('restartFee' in c)) return out
    if (c.restartFee === null) return { ...out, restartFee: null }
    const f = c.restartFee as Record<string, unknown>
    if (
      typeof f === 'object' &&
      f !== null &&
      typeof f.units === 'string' &&
      /^[1-9]\d{0,17}$/.test(f.units) &&
      typeof f.recipient === 'string' &&
      B58.test(f.recipient)
    )
      return { ...out, restartFee: { recipient: f.recipient, units: f.units } }
  }
  return null
}

function parsePayment(v: unknown): PaymentDetail | undefined | null {
  if (v === undefined) return undefined
  const p = v as Record<string, unknown>
  if (
    typeof p === 'object' &&
    p !== null &&
    typeof p.amountDisplay === 'string' &&
    /^\d{1,9}(\.\d{1,6})?$/.test(p.amountDisplay) &&
    typeof p.tokenSymbol === 'string' &&
    /^[A-Z]{2,10}$/.test(p.tokenSymbol) &&
    typeof p.recipient === 'string' &&
    B58.test(p.recipient) &&
    typeof p.reference === 'string' &&
    B58.test(p.reference)
  )
    return { amountDisplay: p.amountDisplay, recipient: p.recipient, reference: p.reference, tokenSymbol: p.tokenSymbol }
  return null
}

export function parsePendingTx(raw: string): PendingTx | null {
  try {
    const v = JSON.parse(raw) as Record<string, unknown>
    const capital = parseCapital(v.capital)
    const payment = parsePayment(v.payment)
    if (
      (v.kind === 'capital' || v.kind === 'payment') &&
      typeof v.wallet === 'string' &&
      B58.test(v.wallet) &&
      typeof v.signature === 'string' &&
      B58.test(v.signature) &&
      typeof v.blockhash === 'string' &&
      B58.test(v.blockhash) &&
      isInt(v.createdAtMs) &&
      (v.stage === 'sent' || v.stage === 'landed' || v.stage === 'final' || v.stage === 'refused') &&
      (v.refusedCode === null || (typeof v.refusedCode === 'string' && CODE.test(v.refusedCode))) &&
      (v.refusedJourney === undefined || (isInt(v.refusedJourney) && v.refusedJourney >= 1)) &&
      capital !== null &&
      payment !== null &&
      (v.kind === 'capital' ? capital !== undefined : payment !== undefined)
    ) {
      return {
        blockhash: v.blockhash,
        createdAtMs: v.createdAtMs,
        kind: v.kind,
        refusedCode: v.refusedCode,
        ...(v.refusedJourney !== undefined ? { refusedJourney: v.refusedJourney as number } : {}),
        signature: v.signature,
        stage: v.stage,
        wallet: v.wallet,
        ...(capital ? { capital } : {}),
        ...(payment ? { payment } : {}),
      }
    }
  } catch {
    // fall through
  }
  return null
}

const keyOf = (kind: TxKind, wallet: string) => `wallet-tx-v1:${kind}:${wallet}`
const submittedKey = (kind: TxKind, wallet: string) => `wallet-tx-v1:submitted:${kind}:${wallet}`
/** The most recent submitted ids kept per kind and wallet (a nonce lives 15 minutes; this is far more than enough). */
const SUBMITTED_KEEP = 50

function readSubmitted(kv: StringKv, kind: TxKind, wallet: string): string[] | 'unreadable' {
  const raw = kv.getString(submittedKey(kind, wallet))
  if (raw === undefined) return []
  try {
    const v = JSON.parse(raw) as unknown
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : 'unreadable'
  } catch {
    return 'unreadable'
  }
}

export function createKvPendingTxStore(kv: StringKv): PendingTxStore {
  return {
    clear: (kind, wallet) => kv.remove(keyOf(kind, wallet)),
    load(kind, wallet) {
      const raw = kv.getString(keyOf(kind, wallet))
      if (raw === undefined) return null
      const p = parsePendingTx(raw)
      return p && p.kind === kind && p.wallet === wallet ? p : 'unreadable'
    },
    save: (p) => kv.set(keyOf(p.kind, p.wallet), JSON.stringify(p)),
    markSubmitted(kind, wallet, id) {
      const list = readSubmitted(kv, kind, wallet)
      const kept = list === 'unreadable' ? [] : list.filter((x) => x !== id)
      kv.set(submittedKey(kind, wallet), JSON.stringify([...kept, id].slice(-SUBMITTED_KEEP)))
    },
    wasSubmitted(kind, wallet, id) {
      const list = readSubmitted(kv, kind, wallet)
      // An unreadable list would block every future note for good; it is reset. The pending record, which is the
      // evidence of a send, is separate and still blocks a new signature while it exists.
      if (list === 'unreadable') {
        kv.remove(submittedKey(kind, wallet))
        return false
      }
      return list.includes(id)
    },
  }
}

export function memoryKv(): StringKv {
  const map = new Map<string, string>()
  return {
    getString: (k) => map.get(k),
    remove: (k) => void map.delete(k),
    set: (k, v) => void map.set(k, v),
  }
}
