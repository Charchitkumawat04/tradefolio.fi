// Sign in with Solana against the tradefolio.fi backend (/v1/auth/challenge + /v1/auth/verify).
// The server issues the exact message text; the wallet signs those bytes through Mobile Wallet Adapter `signMessages`
// and the server verifies the signature (ed25519) against the wallet address. Signing moves no funds and approves no
// transaction. Dependencies are injected so the flow is testable with a mocked API and a mocked wallet.

import type { AuthChallenge, Session } from '@/features/data/api'

import type { StoredSession } from './session-core'

export class SignInError extends Error {
  constructor(
    public readonly code: 'BAD_CHALLENGE' | 'BAD_SIGNATURE',
    message: string,
  ) {
    super(message)
    this.name = 'SignInError'
  }
}

const HEADER = /^[^\n]{1,200} wants you to sign in with your Solana account:$/

/** The app refuses to ask the wallet to sign anything that is not a sign-in message for this address and nonce. */
export function assertSignInMessage(challenge: AuthChallenge, address: string) {
  const lines = challenge.message.split('\n')
  const ok =
    challenge.message.length <= 1200 &&
    lines.length >= 4 &&
    HEADER.test(lines[0]!) &&
    lines[1] === address &&
    lines.some((l) => l === `Nonce: ${challenge.nonce}`)
  if (!ok)
    throw new SignInError('BAD_CHALLENGE', 'The sign-in request from the server looked wrong, so nothing was signed.')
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
  signMessage: (message: Uint8Array) => Promise<Uint8Array>
  challenge: (address: string) => Promise<AuthChallenge>
  verify: (input: { address: string; nonce: string; signed_message: string; signature: string }) => Promise<Session>
}

export async function signInWithSolana(deps: SignInDeps): Promise<StoredSession> {
  const challenge = await deps.challenge(deps.address)
  assertSignInMessage(challenge, deps.address)
  const bytes = new TextEncoder().encode(challenge.message)
  const signed = await deps.signMessage(bytes)
  const signature = extractSignature(bytes, signed)
  const session = await deps.verify({
    address: deps.address,
    nonce: challenge.nonce,
    signature: toBase64(signature),
    signed_message: toBase64(bytes),
  })
  if (session.address !== deps.address) {
    throw new SignInError(
      'BAD_CHALLENGE',
      'The server signed you in as a different address, so the session was discarded.',
    )
  }
  return { address: session.address, expires_ts: session.expires_ts, token: session.token }
}
