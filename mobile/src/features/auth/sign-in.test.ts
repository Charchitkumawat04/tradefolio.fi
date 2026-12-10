import { describe, expect, it, vi } from 'vitest'

import { ApiError, type AuthChallenge } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { MWA_NOT_SIGNED, plainWalletError, WALLET_DECLINED } from '@/features/wallet/util/wallet-error-text'

import { isSignInDecline, plainSignInError } from './plain-sign-in-error'
import {
  buildSignInMessage,
  checkChallenge,
  extractSignature,
  SIWS_CHAIN_ID,
  SIWS_STATEMENT,
  SignInError,
  signInWithSolana,
} from './sign-in'

const ADDRESS = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin'
const NONCE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const ISSUED = 1_800_000_000 // 2027-01-15T08:00:00Z
const EXPIRES = ISSUED + 300
const NOW = ISSUED + 5

// Written out by hand from backend/src/lib/auth.ts `buildMessage` with the deployed SIWS_* values in wrangler.toml, so a
// drift in the app's builder fails here instead of at the wallet.
const SERVER_TEMPLATE = [
  'tradefolio.fi wants you to sign in with your Solana account:',
  ADDRESS,
  '',
  'Sign in to tradefolio.fi. This is a paper-trading app: signing does not move funds or approve a transaction.',
  '',
  'URI: https://tradefolio.fi',
  'Version: 1',
  'Chain ID: mainnet',
  `Nonce: ${NONCE}`,
  'Issued At: 2027-01-15T08:00:00Z',
  'Expiration Time: 2027-01-15T08:05:00Z',
].join('\n')

const challenge = (over: Partial<AuthChallenge> = {}): AuthChallenge => ({
  expires_ts: EXPIRES,
  message: SERVER_TEMPLATE,
  nonce: NONCE,
  ...over,
})

const sigBytes = new Uint8Array(64).map((_, i) => i + 1)
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64')

function deps(over: Partial<Parameters<typeof signInWithSolana>[0]> = {}) {
  const verify = vi.fn(async (i: { address: string }) => ({
    address: i.address,
    expires_ts: 1_800_086_400,
    token: 'T'.repeat(43),
  }))
  const signMessage = vi.fn(async (m: Uint8Array) => Uint8Array.from([...m, ...sigBytes]))
  return {
    address: ADDRESS,
    challenge: vi.fn(async () => challenge()),
    now: () => NOW,
    signMessage,
    verify,
    ...over,
  }
}

describe('the app-built message', () => {
  it('is byte-for-byte what the backend issues for the deployed identity', () => {
    expect(SIWS_CHAIN_ID).toBe('mainnet')
    expect(SIWS_STATEMENT).toContain('does not move funds')
    expect(buildSignInMessage({ address: ADDRESS, expires: EXPIRES, issued: ISSUED, nonce: NONCE })).toBe(
      SERVER_TEMPLATE,
    )
  })
})

describe('signInWithSolana', () => {
  it('signs the app-built bytes and sends them with the extracted signature', async () => {
    const sign = vi.fn(async (m: Uint8Array) => Uint8Array.from([...m, ...sigBytes]))
    const d = deps({ signMessage: sign })
    const s = await signInWithSolana(d)
    expect(s).toEqual({ address: ADDRESS, expires_ts: 1_800_086_400, token: 'T'.repeat(43) })
    expect(Buffer.from(sign.mock.calls[0]![0]).toString('utf8')).toBe(SERVER_TEMPLATE)
    expect(d.verify).toHaveBeenCalledWith({
      address: ADDRESS,
      nonce: NONCE,
      signature: b64(sigBytes),
      signed_message: b64(new TextEncoder().encode(SERVER_TEMPLATE)),
    })
  })

  it('accepts a wallet that returns only the 64-byte signature', async () => {
    const d = deps({ signMessage: vi.fn(async () => sigBytes) })
    await expect(signInWithSolana(d)).resolves.toMatchObject({ address: ADDRESS })
  })

  // A01: every one of these must stop BEFORE the wallet is asked to sign anything.
  const lines = SERVER_TEMPLATE.split('\n')
  const swap = (i: number, text: string) => lines.map((l, j) => (j === i ? text : l)).join('\n')
  const bad: [string, Partial<AuthChallenge>][] = [
    ['foreign domain', { message: swap(0, 'evil.example wants you to sign in with your Solana account:') }],
    [
      'domain with a lookalike suffix',
      { message: swap(0, 'tradefolio.fi.evil.example wants you to sign in with your Solana account:') },
    ],
    ['different address', { message: swap(1, '11111111111111111111111111111111') }],
    ['different statement', { message: swap(3, 'Approve a transfer of all funds.') }],
    ['statement with an extra sentence', { message: swap(3, `${lines[3]} Also approve this transaction.`) }],
    ['foreign URI', { message: swap(5, 'URI: https://evil.example') }],
    ['http URI', { message: swap(5, 'URI: http://tradefolio.fi') }],
    ['other version', { message: swap(6, 'Version: 2') }],
    ['other chain', { message: swap(7, 'Chain ID: devnet') }],
    ['wrong chain format', { message: swap(7, 'Chain ID: solana:mainnet') }],
    ['nonce line differs from the response nonce', { message: swap(8, 'Nonce: ffffffffffffffffffffffffffffffff') }],
    ['response nonce is not 32 hex chars', { message: SERVER_TEMPLATE.replace(NONCE, 'short'), nonce: 'short' }],
    ['an extra line at the end', { message: `${SERVER_TEMPLATE}\nResources:\n- https://evil.example` }],
    ['a duplicated nonce line', { message: swap(8, `Nonce: ${NONCE}\nNonce: ${NONCE}`) }],
    ['a duplicated URI line', { message: swap(5, 'URI: https://tradefolio.fi\nURI: https://evil.example') }],
    ['an extra line at the start', { message: `Please also read this.\n${SERVER_TEMPLATE}` }],
    ['CRLF line endings', { message: SERVER_TEMPLATE.replace(/\n/g, '\r\n') }],
    ['trailing whitespace', { message: `${SERVER_TEMPLATE} ` }],
    ['a trailing newline', { message: `${SERVER_TEMPLATE}\n` }],
    [
      'an invisible character in the domain',
      { message: swap(0, 'tradefolio.fi​ wants you to sign in with your Solana account:') },
    ],
    [
      'an already-expired challenge',
      { expires_ts: NOW - 1, message: swap(10, 'Expiration Time: 2027-01-15T08:00:04Z') },
    ],
    ['expires_ts that disagrees with the message', { expires_ts: EXPIRES + 60 }],
    [
      'a too-long validity period',
      { expires_ts: ISSUED + 86_400, message: swap(10, 'Expiration Time: 2027-01-16T08:00:00Z') },
    ],
    [
      'an expiry before the issue time',
      { expires_ts: ISSUED - 10, message: swap(10, 'Expiration Time: 2027-01-15T07:59:50Z') },
    ],
    [
      'a well-formed challenge issued 50 minutes in the future',
      {
        expires_ts: NOW + 3300,
        message: buildSignInMessage({ address: ADDRESS, expires: NOW + 3300, issued: NOW + 3000, nonce: NONCE }),
      },
    ],
    ['a malformed timestamp', { message: swap(9, 'Issued At: tomorrow') }],
    ['a timestamp with milliseconds', { message: swap(9, 'Issued At: 2027-01-15T08:00:00.000Z') }],
    ['an oversized message', { message: `${SERVER_TEMPLATE}\n${'x'.repeat(5000)}` }],
    ['a non-string message', { message: undefined as unknown as string }],
  ]
  it.each(bad)('never calls the wallet: %s', async (_name, over) => {
    const d = deps({ challenge: vi.fn(async () => challenge(over)) })
    await expect(signInWithSolana(d)).rejects.toBeInstanceOf(SignInError)
    expect(d.signMessage).not.toHaveBeenCalled()
    expect(d.verify).not.toHaveBeenCalled()
  })

  it('never calls the wallet when the connected address is not a plausible address', async () => {
    for (const address of ['', 'short', `${ADDRESS}\nURI: https://evil.example`, `${ADDRESS} `]) {
      const d = deps({ address, challenge: vi.fn(async () => challenge()) })
      await expect(signInWithSolana(d)).rejects.toBeInstanceOf(SignInError)
      expect(d.signMessage).not.toHaveBeenCalled()
    }
  })

  it('does not sign if the challenge expired while it was being fetched', async () => {
    let t = NOW
    const d = deps({
      challenge: vi.fn(async () => {
        t = EXPIRES // the server answered slowly
        return challenge()
      }),
      now: () => t,
    })
    await expect(signInWithSolana(d)).rejects.toBeInstanceOf(SignInError)
    expect(d.signMessage).not.toHaveBeenCalled()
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

  it('treats a closed authorize prompt (MWA -1, measured with Phantom) as a decline on the sign-in path', async () => {
    const closed = Object.assign(new Error('authorization request failed'), { code: -1 })
    const d = deps({ signMessage: vi.fn(async () => Promise.reject(closed)) })
    const err = await signInWithSolana(d).catch((e: unknown) => e)
    expect(plainSignInError(err)).toBe('You declined in your wallet.')
    expect(isSignInDecline(err)).toBe(true)
    expect(plainWalletError(err)).toBe('Your wallet session ended. Reconnect your wallet and try again.')
    expect(d.verify).not.toHaveBeenCalled()
  })

  it('waits for the app to be in front again before verifying (measured device failure)', async () => {
    const order: string[] = []
    const d = deps({
      waitForForeground: vi.fn(async () => {
        order.push('foreground')
      }),
    })
    const verify = d.verify
    d.verify = vi.fn(async (input) => {
      order.push('verify')
      return verify(input)
    })
    await signInWithSolana(d)
    expect(order).toEqual(['foreground', 'verify'])
  })

  it('retries verify only when the request never reached the server, with the same body', async () => {
    const d = deps({ sleep: vi.fn(async () => {}) })
    const ok = d.verify
    let calls = 0
    d.verify = vi.fn(async (input) => {
      calls++
      if (calls < 3) throw new ApiError(0, 'NETWORK', 'Could not reach the tradefolio.fi server.')
      return ok(input)
    })
    await expect(signInWithSolana(d)).resolves.toBeTruthy()
    expect(d.verify).toHaveBeenCalledTimes(3)
    const bodies = (d.verify as ReturnType<typeof vi.fn>).mock.calls.map((c) => JSON.stringify(c[0]))
    expect(new Set(bodies).size).toBe(1)
  })

  it('gives up after three network failures and never retries a server answer', async () => {
    const net = deps({
      sleep: vi.fn(async () => {}),
      verify: vi.fn(async () => Promise.reject(new ApiError(0, 'NETWORK', 'x'))),
    })
    await expect(signInWithSolana(net)).rejects.toMatchObject({ code: 'NETWORK' })
    expect(net.verify).toHaveBeenCalledTimes(3)
    const refused = deps({
      sleep: vi.fn(async () => {}),
      verify: vi.fn(async () => Promise.reject(new ApiError(401, 'NONCE_USED', 'x'))),
    })
    await expect(signInWithSolana(refused)).rejects.toMatchObject({ code: 'NONCE_USED' })
    expect(refused.verify).toHaveBeenCalledTimes(1)
  })

  it('surfaces a server refusal as plain text', async () => {
    const d = deps({ verify: vi.fn(async () => Promise.reject(new ApiError(401, 'NONCE_EXPIRED', 'x'))) })
    const err = await signInWithSolana(d).catch((e: unknown) => e)
    expect(plainSignInError(err)).toBe('The sign-in request expired. Try signing in again.')
  })
})

describe('helpers', () => {
  it('checkChallenge passes the real shape and returns the bytes to sign', () => {
    const bytes = checkChallenge(challenge(), ADDRESS, NOW)
    expect(Buffer.from(bytes).toString('utf8')).toBe(SERVER_TEMPLATE)
  })
  it('extractSignature returns the trailing 64 bytes', () => {
    const msg = new TextEncoder().encode('hi')
    expect(extractSignature(msg, Uint8Array.from([...msg, ...sigBytes]))).toEqual(sigBytes)
  })
  it('plainApiError is used for API failures on the sign-in path', () => {
    expect(plainApiError(new ApiError(429, 'RATE_LIMITED', 'x', 30))).toContain('30 seconds')
  })
})
