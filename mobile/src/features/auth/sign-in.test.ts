import { describe, expect, it, vi } from 'vitest'

import type { AuthChallenge } from '@/features/data/api'
import { ApiError } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { MWA_NOT_SIGNED, plainWalletError, WALLET_DECLINED } from '@/features/wallet/util/wallet-error-text'

import { assertSignInMessage, extractSignature, SignInError, signInWithSolana } from './sign-in'
import { plainSignInError } from './plain-sign-in-error'

const ADDRESS = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin'
const NONCE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const MESSAGE = [
  'tradefolio.fi wants you to sign in with your Solana account:',
  ADDRESS,
  '',
  'Sign in to tradefolio.fi. This is a paper-trading app: signing does not move funds or approve a transaction.',
  '',
  'URI: https://tradefolio.fi',
  'Version: 1',
  'Chain ID: solana:mainnet',
  `Nonce: ${NONCE}`,
  'Issued At: 2026-12-10T12:00:00Z',
  'Expiration Time: 2026-12-10T12:05:00Z',
].join('\n')
const challenge: AuthChallenge = { expires_ts: 1_800_000_300, message: MESSAGE, nonce: NONCE }

const sigBytes = new Uint8Array(64).map((_, i) => i + 1)
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64')

function deps(over: Partial<Parameters<typeof signInWithSolana>[0]> = {}) {
  const verify = vi.fn(async (i: { address: string }) => ({
    address: i.address,
    expires_ts: 1_800_086_400,
    token: 'T'.repeat(43),
  }))
  const signMessage = vi.fn(async (m: Uint8Array) => Uint8Array.from([...m, ...sigBytes]))
  return { address: ADDRESS, challenge: vi.fn(async () => challenge), signMessage, verify, ...over }
}

describe('signInWithSolana', () => {
  it('signs the exact challenge bytes and sends them with the extracted signature', async () => {
    const sign = vi.fn(async (m: Uint8Array) => Uint8Array.from([...m, ...sigBytes]))
    const d = deps({ signMessage: sign })
    const s = await signInWithSolana(d)
    expect(s).toEqual({ address: ADDRESS, expires_ts: 1_800_086_400, token: 'T'.repeat(43) })
    expect(Buffer.from(sign.mock.calls[0]![0]).toString('utf8')).toBe(MESSAGE)
    expect(d.verify).toHaveBeenCalledWith({
      address: ADDRESS,
      nonce: NONCE,
      signature: b64(sigBytes),
      signed_message: b64(new TextEncoder().encode(MESSAGE)),
    })
  })

  it('accepts a wallet that returns only the 64-byte signature', async () => {
    const d = deps({ signMessage: vi.fn(async () => sigBytes) })
    await expect(signInWithSolana(d)).resolves.toMatchObject({ address: ADDRESS })
  })

  it('stops, without signing, when the server message is not a sign-in for this address and nonce', async () => {
    const bad = [
      { ...challenge, message: 'Send 100 SOL to evil' },
      { ...challenge, message: MESSAGE.replace(ADDRESS, '11111111111111111111111111111111') },
      { ...challenge, message: MESSAGE.replace(`Nonce: ${NONCE}`, 'Nonce: other') },
      { ...challenge, message: MESSAGE + 'x'.repeat(2000) },
    ]
    for (const c of bad) {
      const d = deps({ challenge: vi.fn(async () => c) })
      await expect(signInWithSolana(d)).rejects.toBeInstanceOf(SignInError)
      expect(d.signMessage).not.toHaveBeenCalled()
      expect(d.verify).not.toHaveBeenCalled()
    }
  })

  it('rejects a wallet that signed different text or returned an odd shape', async () => {
    const other = deps({
      signMessage: vi.fn(async (m: Uint8Array) => Uint8Array.from([...m.map((x) => x ^ 1), ...sigBytes])),
    })
    await expect(signInWithSolana(other)).rejects.toMatchObject({ code: 'BAD_SIGNATURE' })
    const odd = deps({ signMessage: vi.fn(async () => new Uint8Array(10)) })
    await expect(signInWithSolana(odd)).rejects.toMatchObject({ code: 'BAD_SIGNATURE' })
    expect(other.verify).not.toHaveBeenCalled()
  })

  it('discards a session the server issued for another address', async () => {
    const d = deps({ verify: vi.fn(async () => ({ address: 'Someone', expires_ts: 1, token: 'T'.repeat(43) })) })
    await expect(signInWithSolana(d)).rejects.toBeInstanceOf(SignInError)
  })

  it('propagates a wallet decline so the UI can stay calm', async () => {
    const decline = Object.assign(new Error('-3/sign request declined'), { code: MWA_NOT_SIGNED })
    const d = deps({ signMessage: vi.fn(async () => Promise.reject(decline)) })
    const err = await signInWithSolana(d).catch((e: unknown) => e)
    expect(plainWalletError(err)).toBe(WALLET_DECLINED)
    expect(plainSignInError(err)).toBe('You declined in your wallet.')
    expect(d.verify).not.toHaveBeenCalled()
  })

  it('surfaces a server refusal as plain text', async () => {
    const d = deps({ verify: vi.fn(async () => Promise.reject(new ApiError(401, 'NONCE_EXPIRED', 'x'))) })
    const err = await signInWithSolana(d).catch((e: unknown) => e)
    expect(plainSignInError(err)).toBe('The sign-in request expired. Try signing in again.')
  })
})

describe('helpers', () => {
  it('assertSignInMessage passes the real shape', () => {
    expect(() => assertSignInMessage(challenge, ADDRESS)).not.toThrow()
  })
  it('extractSignature returns the trailing 64 bytes', () => {
    const msg = new TextEncoder().encode('hi')
    expect(extractSignature(msg, Uint8Array.from([...msg, ...sigBytes]))).toEqual(sigBytes)
  })
  it('plainApiError is used for API failures on the sign-in path', () => {
    expect(plainApiError(new ApiError(429, 'RATE_LIMITED', 'x', 30))).toContain('30 seconds')
  })
})
