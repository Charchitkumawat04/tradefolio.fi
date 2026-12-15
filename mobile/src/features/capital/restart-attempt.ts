// T-PD-37 (finding 1, app): one signing attempt per wallet and journey. A paid restart's pre-sign refresh reserves the
// note on the server with an `attempt_id`; the commit carries the same id. The id is made once per reviewed note
// (wallet + nonce) and kept on this phone, so a wallet decline, a retry or a cold restart reuses it. Pure apart from the
// injected storage.

import { ApiError } from '@/features/data/api'

/** The contract's shape: 16 to 64 of letters, digits, "_" and "-". */
export const ATTEMPT_ID = /^[A-Za-z0-9_-]{16,64}$/

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** 32 random characters (about 190 bits). */
export function newSigningAttemptId(randomBytes: (n: number) => Uint8Array): string {
  const b = randomBytes(32)
  let s = ''
  for (let i = 0; i < 32; i++) s += ALPHABET[b[i]! % ALPHABET.length]
  return s
}

export interface AttemptKv {
  getString(key: string): string | undefined
  set(key: string, value: string): void
}

const keyOf = (wallet: string, nonce: string) => `restart-attempt-v1:${wallet}:${nonce}`

/** The attempt id of this reviewed note: the one already kept for it, or a new one, saved before it is used. */
export function attemptFor(kv: AttemptKv, wallet: string, nonce: string, randomBytes: (n: number) => Uint8Array): string {
  const kept = kv.getString(keyOf(wallet, nonce))
  if (kept && ATTEMPT_ID.test(kept)) return kept
  const id = newSigningAttemptId(randomBytes)
  kv.set(keyOf(wallet, nonce), id) // throws when it cannot be saved: then nothing is reserved or signed
  return id
}

/** 409 RESTART_SIGNING_IN_PROGRESS: minutes to wait (at least 1), or null for any other answer. */
export function signingInProgress(e: unknown): { minutes: number } | null {
  if (!(e instanceof ApiError) || e.status !== 409 || e.code !== 'RESTART_SIGNING_IN_PROGRESS') return null
  const s = e.details?.retry_after_s
  const secs = typeof s === 'number' && Number.isFinite(s) && s > 0 ? s : (e.retryAfterSeconds ?? 600)
  return { minutes: Math.max(1, Math.ceil(secs / 60)) }
}

/** Exactly the packet's sentence. */
export function signingInProgressText(minutes: number): string {
  return `A restart is already being signed for this wallet. Wait ${minutes} min and try again. Do not approve it twice.`
}
