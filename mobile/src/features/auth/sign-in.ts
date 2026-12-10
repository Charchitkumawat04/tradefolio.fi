// Sign in with Solana against the tradefolio.fi backend (/v1/auth/challenge + /v1/auth/verify).
// The app NEVER hands server-supplied text to the wallet. It builds the canonical sign-in message itself from pinned
// identity (domain and URI from app-identity.ts, the chain and statement below), the connected address, and only the
// nonce and two timestamps taken from the challenge after strict validation. The server's message must equal that text
// byte for byte, otherwise nothing is signed (review A01). The wallet signs those bytes through Mobile Wallet Adapter
// `signMessages`; the server verifies the ed25519 signature. Signing moves no funds and approves no transaction.
// Dependencies are injected so the flow is testable with a mocked API and a mocked wallet.

import type { AuthChallenge, Session } from '@/features/data/api'
import { APP_IDENTITY } from '@/features/core/data-access/app-identity'
import { isWalletDecline, MWA_AUTHORIZATION_FAILED, MWA_NOT_SIGNED } from '@/features/wallet/util/wallet-error-text'

import type { StoredSession } from './session-core'

export class SignInError extends Error {
  constructor(
    public readonly code: 'BAD_CHALLENGE' | 'BAD_SIGNATURE' | 'SUPERSEDED' | 'STORAGE',
    message: string,
  ) {
    super(message)
    this.name = 'SignInError'
  }
}

// Pinned to the backend's deployed values: backend/wrangler.toml SIWS_DOMAIN / SIWS_URI / SIWS_CHAIN_ID and the
// statement in backend/src/lib/auth.ts `buildMessage`. A change there must change these in the same release.
export const SIWS_DOMAIN = 'tradefolio.fi'
export const SIWS_CHAIN_ID = 'mainnet'
export const SIWS_STATEMENT =
  'Sign in to tradefolio.fi. This is a paper-trading app: signing does not move funds or approve a transaction.'

/** The server's nonce is 128 random bits, hex. */
const NONCE = /^[0-9a-f]{32}$/
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const MAX_MESSAGE_BYTES = 1200
/** The server issues challenges for 5 minutes (NONCE_TTL_S). Anything longer is not ours. */
const MAX_VALIDITY_S = 300
/** How far ahead of this phone's clock a challenge may be issued. */
const CLOCK_SKEW_S = 60

function iso(ts: number): string {
  return new Date(ts * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** Same template as backend/src/lib/auth.ts `buildMessage`, with the app's pinned identity. */
export function buildSignInMessage(p: { address: string; nonce: string; issued: number; expires: number }): string {
  return [
    `${APP_IDENTITY.name} wants you to sign in with your Solana account:`,
    p.address,
    '',
    SIWS_STATEMENT,
    '',
    `URI: ${APP_IDENTITY.uri}`,
    'Version: 1',
    `Chain ID: ${SIWS_CHAIN_ID}`,
    `Nonce: ${p.nonce}`,
    `Issued At: ${iso(p.issued)}`,
    `Expiration Time: ${iso(p.expires)}`,
  ].join('\n')
}

function bad(): never {
  throw new SignInError('BAD_CHALLENGE', 'The sign-in request from the server looked wrong, so nothing was signed.')
}

/** The single timestamp on the line starting with `label`, as unix seconds; fails if absent, repeated or not canonical. */
function stamp(lines: string[], label: string): number {
  const hits = lines.filter((l) => l.startsWith(label))
  if (hits.length !== 1) bad()
  const text = hits[0]!.slice(label.length)
  if (!ISO.test(text)) bad()
  const ms = Date.parse(text)
  if (!Number.isFinite(ms)) bad()
  const ts = ms / 1000
  if (iso(ts) !== text) bad() // rejects impossible dates such as Feb 31
  return ts
}

/**
 * Validates the challenge and returns the bytes to sign, built by the app. Throws (so the wallet is never asked) if
 * anything about the challenge differs from the canonical message for this address, or if it is expired, too long
 * lived, or issued in the future.
 */
export function checkChallenge(challenge: AuthChallenge, address: string, nowSec: number): Uint8Array {
  return checkChallengeParts(challenge, address, nowSec).bytes
}

/** As `checkChallenge`, also returning the nonce and the two validated timestamps (unix seconds). */
function checkChallengeParts(challenge: AuthChallenge, address: string, nowSec: number) {
  if (typeof address !== 'string' || !ADDRESS.test(address)) bad()
  const { message, nonce, expires_ts: expiresTs } = challenge
  if (typeof message !== 'string' || typeof nonce !== 'string' || !NONCE.test(nonce)) bad()
  if (typeof expiresTs !== 'number' || !Number.isInteger(expiresTs)) bad()
  const bytes = new TextEncoder().encode(message)
  if (bytes.length > MAX_MESSAGE_BYTES) bad()

  const lines = message.split('\n')
  const issued = stamp(lines, 'Issued At: ')
  const expires = stamp(lines, 'Expiration Time: ')
  if (expires !== expiresTs) bad()
  if (expires <= issued || expires - issued > MAX_VALIDITY_S) bad()
  if (issued > nowSec + CLOCK_SKEW_S) bad()
  if (nowSec >= expires) bad()

  const canonical = buildSignInMessage({ address, expires, issued, nonce })
  if (message !== canonical) bad()
  return { bytes: new TextEncoder().encode(canonical), expires, issued, nonce }
}

/**
 * The MWA 2.0 sign-in payload for one combined Connect + Sign in sheet. Every field is the app's pinned identity or a
 * value taken from the challenge after `checkChallenge` accepted it; no server text is passed through.
 */
export interface SiwsPayload {
  readonly domain: string
  readonly address: string
  readonly statement: string
  readonly uri: string
  readonly version: '1'
  readonly chainId: string
  readonly nonce: string
  readonly issuedAt: string
  readonly expirationTime: string
}

/** What the one-sheet call hands back (the wallet's answer, decoded to bytes; the address is the account it signed for). */
export interface WalletSignIn {
  address: string
  signedMessage: Uint8Array
  signature: Uint8Array
}

/** MWA -1 (authorization closed), -3 (sign request declined), association cancelled, or decline wording in the message. */
function isDeclineSignal(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined
  if (code === MWA_AUTHORIZATION_FAILED || code === MWA_NOT_SIGNED || code === 'ERROR_ASSOCIATION_CANCELLED')
    return true
  return isWalletDecline(error)
}

/**
 * The wallet answered the sign-in request but not with a sign-in result, or said it does not do SIWS: only then is the
 * two-step path used. A decline or closed sheet, a missing wallet or a lost connection is never "unsupported".
 */
export function isSignInUnsupported(error: unknown): boolean {
  // A recognized decline or cancel always wins, even if its message also says "unsupported" (T-A5-11): the user closed the
  // sheet, so a second sheet must never open. These are the same signals `isSignInDecline` reads.
  if (isDeclineSignal(error)) return false
  const message =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : ''
  return /sign in result not retrieved|not\s+supported|unsupported/i.test(message)
}

/** The wallet's answer must be exactly the canonical message, for the connected address, with a 64-byte signature. */
function checkWalletSignIn(out: unknown, address: string, bytes: Uint8Array): Uint8Array {
  const refuse = (): never => {
    throw new SignInError(
      'BAD_SIGNATURE',
      'The wallet returned a sign-in that does not match the request, so it was refused.',
    )
  }
  if (typeof out !== 'object' || out === null) return refuse()
  const r = out as Partial<WalletSignIn>
  if (typeof r.address !== 'string' || r.address !== address) return refuse()
  if (!(r.signedMessage instanceof Uint8Array) || r.signedMessage.length !== bytes.length) return refuse()
  for (let i = 0; i < bytes.length; i++) if (r.signedMessage[i] !== bytes[i]) return refuse()
  if (!(r.signature instanceof Uint8Array) || r.signature.length !== 64) return refuse()
  return r.signature
}

const B64_TEXT = /^[A-Za-z0-9+/_-]+={0,2}$/

/**
 * `@wallet-ui/react-native-kit` 4.4.2 `convertSignInResult` turns the wallet's base64 `signed_message` and `signature`
 * strings into bytes with `TextEncoder` instead of decoding them, so the app receives the base64 text's bytes.
 * Device finding (Phantom, production): the wallet signed the exact canonical message, and the app refused it.
 * When the bytes are entirely base64 / base64url text, decode them; anything else (real raw bytes) passes through.
 * The strict comparison in `checkWalletSignIn` still runs on the result, and the server verifies the signature.
 */
export function decodeWalletBytes(value: Uint8Array): Uint8Array {
  if (value.length === 0) return value
  let text = ''
  for (let i = 0; i < value.length; i++) text += String.fromCharCode(value[i])
  if (!B64_TEXT.test(text)) return value
  const std = text.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  if (std.length % 4 === 1) return value
  let bin: string
  try {
    bin = atob(std + '='.repeat((4 - (std.length % 4)) % 4))
  } catch {
    return value
  }
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/**
 * MWA `signMessages` returns each payload with its 64-byte ed25519 signature appended (a wallet that returns only the
 * 64-byte signature is also accepted). Returns the signature, or throws if the shape is not one of those.
 */
export function extractSignature(message: Uint8Array, signed: Uint8Array): Uint8Array {
  if (signed.length === 64) return signed
  if (signed.length === message.length + 64) {
    for (let i = 0; i < message.length; i++) {
      if (signed[i] !== message[i])
        throw new SignInError('BAD_SIGNATURE', 'The wallet signed different text than requested.')
    }
    return signed.slice(message.length)
  }
  throw new SignInError('BAD_SIGNATURE', 'The wallet returned a signature in an unexpected shape.')
}

export interface SignInDeps {
  address: string
  /** Two-step path: sign the message bytes with Mobile Wallet Adapter `signMessages` (a second wallet prompt). */
  signMessage: (message: Uint8Array) => Promise<Uint8Array>
  /**
   * One-sheet path: a single MWA `authorize` with `sign_in_payload`. Preferred when given; the two-step path is used
   * only if the wallet does not support it (`isSignInUnsupported`).
   */
  signInWithWallet?: (payload: SiwsPayload) => Promise<WalletSignIn>
  challenge: (address: string) => Promise<AuthChallenge>
  verify: (input: { address: string; nonce: string; signed_message: string; signature: string }) => Promise<Session>
  /** Unix seconds; injectable for tests. */
  now?: () => number
  /**
   * Resolves once the app is back in the foreground (bounded). Measured on the founder's Samsung against the deployed
   * Worker: a verify sent the instant the wallet returned, while the wallet app was still in front, failed to connect.
   */
  waitForForeground?: () => Promise<void>
  /** Injectable delay for the verify retry. */
  sleep?: (ms: number) => Promise<void>
}

const VERIFY_ATTEMPTS = 3
const isNetworkError = (e: unknown) =>
  typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'NETWORK'

export async function signInWithSolana(deps: SignInDeps): Promise<StoredSession> {
  const now = deps.now ?? (() => Math.floor(Date.now() / 1000))
  const challenge = await deps.challenge(deps.address)
  // Read the clock after the network round trip: a slow answer must not leave the wallet a nearly-dead challenge.
  const parts = checkChallengeParts(challenge, deps.address, now())
  const bytes = parts.bytes
  let signature: Uint8Array | undefined
  if (deps.signInWithWallet) {
    const payload: SiwsPayload = {
      address: deps.address,
      chainId: SIWS_CHAIN_ID,
      domain: SIWS_DOMAIN,
      expirationTime: iso(parts.expires),
      issuedAt: iso(parts.issued),
      nonce: parts.nonce,
      statement: SIWS_STATEMENT,
      uri: APP_IDENTITY.uri,
      version: '1',
    }
    try {
      signature = checkWalletSignIn(await deps.signInWithWallet(payload), deps.address, bytes)
    } catch (e) {
      // Only "this wallet cannot do it" falls back. A wrong answer, a decline or any other failure ends the sign-in.
      if (e instanceof SignInError || !isSignInUnsupported(e)) throw e
    }
  }
  if (!signature) {
    // Two-step path. The first attempt may have taken a while: the challenge must still be live before the next prompt.
    const again = checkChallenge(challenge, deps.address, now())
    signature = extractSignature(again, await deps.signMessage(again))
  }
  if (deps.waitForForeground) await deps.waitForForeground()
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const body = {
    address: deps.address,
    nonce: challenge.nonce,
    signature: toBase64(signature),
    signed_message: toBase64(bytes),
  }
  // Only a request that never reached the server (NETWORK) is retried, with the same single-use nonce: if an earlier
  // attempt did reach it, the server refuses the reused nonce and the user simply signs in again.
  let session: Session | undefined
  for (let attempt = 1; ; attempt++) {
    try {
      session = await deps.verify(body)
      break
    } catch (e) {
      if (!isNetworkError(e) || attempt >= VERIFY_ATTEMPTS) throw e
      await sleep(attempt * 750)
    }
  }
  if (session.address !== deps.address) {
    throw new SignInError(
      'BAD_CHALLENGE',
      'The server signed you in as a different address, so the session was discarded.',
    )
  }
  return { address: session.address, expires_ts: session.expires_ts, token: session.token }
}
