import { describe, expect, it, vi } from 'vitest'

import { ApiError, type AuthChallenge } from '@/features/data/api'
import { APP_IDENTITY } from '@/features/core/data-access/app-identity'
import { MWA_NOT_SIGNED, plainWalletError, WALLET_DECLINED } from '@/features/wallet/util/wallet-error-text'

import { isSignInDecline, plainSignInError } from './plain-sign-in-error'
import {
  isSignInUnsupported,
  SIWS_CHAIN_ID,
  SIWS_DOMAIN,
  SIWS_STATEMENT,
  SignInError,
  signInWithSolana,
  type SiwsPayload,
} from './sign-in'

// One MWA `authorize` carrying a sign_in_payload (MWA 2.0 SIWS): the wallet shows a single Connect + Sign in sheet.
// Device finding (T-A5-09): two sequential prompts (authorize, then sign_messages) are unreliable with Phantom.

const ADDRESS = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin'
const OTHER = '7vXQmGjU5jYb8N3VQHdC7mQy1y9gHcM1Z2uFvL5r9ePk'
const NONCE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const ISSUED = 1_800_000_000
const EXPIRES = ISSUED + 300
const NOW = ISSUED + 5

const CANONICAL = [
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
const CANONICAL_BYTES = new TextEncoder().encode(CANONICAL)

const challenge = (over: Partial<AuthChallenge> = {}): AuthChallenge => ({
  expires_ts: EXPIRES,
  message: CANONICAL,
  nonce: NONCE,
  ...over,
})

const sig = new Uint8Array(64).map((_, i) => i + 1)
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64')

type WalletOut = { address: string; signedMessage: Uint8Array; signature: Uint8Array }

function deps(over: Record<string, unknown> = {}) {
  const order: string[] = []
  const signInWithWallet = vi.fn(async (_p: SiwsPayload): Promise<WalletOut> => {
    order.push('wallet')
    return { address: ADDRESS, signature: sig, signedMessage: CANONICAL_BYTES }
  })
  const signMessage = vi.fn(async (m: Uint8Array) => {
    order.push('signMessage')
    return Uint8Array.from([...m, ...sig])
  })
  const verify = vi.fn(async (i: { address: string }) => {
    order.push('verify')
    return { address: i.address, expires_ts: 1_800_086_400, token: 'T'.repeat(43) }
  })
  const challengeFn = vi.fn(async () => {
    order.push('challenge')
    return challenge()
  })
  const defaults = {
    address: ADDRESS,
    challenge: challengeFn,
    now: () => NOW,
    order,
    signInWithWallet,
    signMessage,
    sleep: vi.fn(async () => {}),
    verify,
  }
  return Object.assign(defaults, over)
}

describe('one sheet: the payload the wallet is given', () => {
  it('carries exactly the pinned identity and the validated challenge, and nothing from the server text', async () => {
    const d = deps()
    await signInWithSolana(d)
    expect(d.signInWithWallet).toHaveBeenCalledTimes(1)
    expect(d.signInWithWallet.mock.calls[0]![0]).toEqual({
      address: ADDRESS,
      chainId: 'mainnet',
      domain: 'tradefolio.fi',
      expirationTime: '2027-01-15T08:05:00Z',
      issuedAt: '2027-01-15T08:00:00Z',
      nonce: NONCE,
      statement: SIWS_STATEMENT,
      uri: 'https://tradefolio.fi',
      version: '1',
    })
  })

  it('uses the pinned constants, which agree with the app identity the wallet is shown', () => {
    expect(SIWS_DOMAIN).toBe(APP_IDENTITY.name)
    expect(APP_IDENTITY.uri).toBe(`https://${SIWS_DOMAIN}`)
    expect(SIWS_CHAIN_ID).toBe('mainnet')
  })

  it('fetches the challenge before the wallet is opened, then verifies once, with no second prompt', async () => {
    const d = deps()
    const s = await signInWithSolana(d)
    expect(d.order).toEqual(['challenge', 'wallet', 'verify'])
    expect(d.signMessage).not.toHaveBeenCalled()
    expect(s).toEqual({ address: ADDRESS, expires_ts: 1_800_086_400, token: 'T'.repeat(43) })
  })

  it('sends the canonical bytes and the wallet signature to verify', async () => {
    const d = deps()
    await signInWithSolana(d)
    expect(d.verify).toHaveBeenCalledWith({
      address: ADDRESS,
      nonce: NONCE,
      signature: b64(sig),
      signed_message: b64(CANONICAL_BYTES),
    })
  })

  it('never opens the wallet for a challenge that is not the canonical message for this address', async () => {
    for (const bad of [
      challenge({ message: CANONICAL.replace('mainnet', 'devnet') }),
      challenge({ message: CANONICAL.replace('https://tradefolio.fi', 'https://evil.example') }),
      challenge({ message: CANONICAL.replace(ADDRESS, OTHER) }),
      challenge({ expires_ts: EXPIRES - 1 }),
    ]) {
      const d = deps({ challenge: vi.fn(async () => bad) })
      await expect(signInWithSolana(d)).rejects.toBeInstanceOf(SignInError)
      expect(d.signInWithWallet).not.toHaveBeenCalled()
      expect(d.signMessage).not.toHaveBeenCalled()
      expect(d.verify).not.toHaveBeenCalled()
    }
  })

  it('waits for the foreground after the sheet and before verify, and retries verify only on NETWORK with the same body', async () => {
    const d = deps({
      waitForForeground: vi.fn(async () => {
        d.order.push('foreground')
      }),
    })
    const ok = d.verify
    let n = 0
    d.verify = vi.fn(async (i: { address: string }) => {
      if (++n === 1) throw new ApiError(0, 'NETWORK', 'x')
      return ok(i)
    })
    await signInWithSolana(d)
    expect(d.order).toEqual(['challenge', 'wallet', 'foreground', 'verify'])
    expect(d.verify).toHaveBeenCalledTimes(2)
    expect(d.verify.mock.calls[1]).toEqual(d.verify.mock.calls[0])
  })
})

describe('one sheet: what the wallet returns is checked before anything is sent', () => {
  const refuses = async (out: Partial<WalletOut> | (() => Promise<WalletOut>)) => {
    const d = deps({
      signInWithWallet: vi.fn(
        typeof out === 'function'
          ? out
          : async () => ({ address: ADDRESS, signature: sig, signedMessage: CANONICAL_BYTES, ...out }),
      ),
    })
    const err = await signInWithSolana(d).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(SignInError)
    expect((err as SignInError).code).toBe('BAD_SIGNATURE')
    expect(d.verify).not.toHaveBeenCalled()
    expect(d.signMessage).not.toHaveBeenCalled() // a wrong answer is refused, not retried through the old path
  }

  it('refuses a signed_message that differs in ANY single byte', async () => {
    for (let i = 0; i < CANONICAL_BYTES.length; i++) {
      const tampered = CANONICAL_BYTES.slice()
      tampered[i] = tampered[i]! ^ 0x01
      await refuses({ signedMessage: tampered })
    }
  })

  it('refuses a signed_message that is longer, shorter or empty', async () => {
    await refuses({ signedMessage: Uint8Array.from([...CANONICAL_BYTES, 10]) })
    await refuses({ signedMessage: CANONICAL_BYTES.slice(0, -1) })
    await refuses({ signedMessage: new Uint8Array(0) })
    await refuses({ signedMessage: Uint8Array.from([...CANONICAL_BYTES, ...sig]) })
  })

  it('refuses an address that is not the connected one', async () => {
    await refuses({ address: OTHER })
    await refuses({ address: '' })
  })

  it('refuses a signature that is not 64 bytes', async () => {
    await refuses({ signature: sig.slice(0, 63) })
    await refuses({ signature: Uint8Array.from([...sig, 1]) })
    await refuses({ signature: new Uint8Array(0) })
  })

  it('refuses an answer that is not the expected shape at all', async () => {
    await refuses(async () => ({ address: ADDRESS }) as unknown as WalletOut)
    await refuses(async () => null as unknown as WalletOut)
  })
})

describe('one sheet: fallback to the two-step path', () => {
  const fallbackCases: [string, unknown][] = [
    ['kit: no sign_in_result', new Error('Sign in result not retrieved.')],
    [
      'wallet says sign-in is not supported',
      Object.assign(new Error('sign_in_payload is not supported'), { code: -2 }),
    ],
    ['unsupported feature text', new Error('Unsupported feature: solana:signInWithSolana')],
  ]
  it.each(fallbackCases)('%s: signs the same canonical bytes with signMessages and verifies', async (_n, err) => {
    const d = deps({ signInWithWallet: vi.fn(async () => Promise.reject(err)) })
    const s = await signInWithSolana(d)
    expect(d.signMessage).toHaveBeenCalledTimes(1)
    expect(Buffer.from(d.signMessage.mock.calls[0]![0]).toString('utf8')).toBe(CANONICAL)
    expect(d.verify).toHaveBeenCalledWith({
      address: ADDRESS,
      nonce: NONCE,
      signature: b64(sig),
      signed_message: b64(CANONICAL_BYTES),
    })
    expect(d.order).toEqual(['challenge', 'signMessage', 'verify'])
    expect(s.address).toBe(ADDRESS)
  })

  it('re-checks that the challenge is still valid before the second prompt', async () => {
    let now = NOW
    const d = deps({
      now: () => now,
      signInWithWallet: vi.fn(async () => {
        now = EXPIRES + 1 // the first attempt took longer than the challenge lives
        throw new Error('Sign in result not retrieved.')
      }),
    })
    const err = await signInWithSolana(d).catch((e: unknown) => e)
    expect((err as SignInError).code).toBe('BAD_CHALLENGE')
    expect(d.signMessage).not.toHaveBeenCalled()
    expect(d.verify).not.toHaveBeenCalled()
  })

  it('without a one-sheet function the two-step path is used as before', async () => {
    const d = deps({ signInWithWallet: undefined })
    await signInWithSolana(d)
    expect(d.order).toEqual(['challenge', 'signMessage', 'verify'])
  })

  it('a wrong answer from the fallback path is still refused (wallet signed other text)', async () => {
    const d = deps({
      signInWithWallet: vi.fn(async () => Promise.reject(new Error('Sign in result not retrieved.'))),
      signMessage: vi.fn(async () => Uint8Array.from([...new TextEncoder().encode('other'), ...sig])),
    })
    await expect(signInWithSolana(d)).rejects.toMatchObject({ code: 'BAD_SIGNATURE' })
    expect(d.verify).not.toHaveBeenCalled()
  })
})

describe('one sheet: declining never falls back and reads as a decline', () => {
  const declines: [string, unknown][] = [
    [
      'association cancelled (code, as in logcat)',
      Object.assign(new Error('association cancelled by user'), { code: 'ERROR_ASSOCIATION_CANCELLED' }),
    ],
    ['association cancelled (message only)', new Error('association cancelled by user')],
    ['authorization closed (-1)', Object.assign(new Error('authorization request failed'), { code: -1 })],
    ['sign request declined (-3)', Object.assign(new Error('-3/sign request declined'), { code: MWA_NOT_SIGNED })],
  ]
  it.each(declines)('%s', async (_n, err) => {
    const d = deps({ signInWithWallet: vi.fn(async () => Promise.reject(err)) })
    const e = await signInWithSolana(d).catch((x: unknown) => x)
    expect(plainSignInError(e)).toBe(WALLET_DECLINED)
    expect(isSignInDecline(e)).toBe(true)
    expect(d.signMessage).not.toHaveBeenCalled() // no second sheet after a decline
    expect(d.verify).not.toHaveBeenCalled()
  })

  // T-A5-11: a recognized decline/cancel code wins even when the message also contains "unsupported" / "not supported".
  const declineWithUnsupportedText: [string, unknown][] = [
    [
      'association cancelled code + "unsupported" text',
      Object.assign(new Error('Unsupported request: association cancelled'), { code: 'ERROR_ASSOCIATION_CANCELLED' }),
    ],
    [
      'authorization closed (-1) + "not supported" text',
      Object.assign(new Error('sign_in_payload is not supported by this build'), { code: -1 }),
    ],
    [
      'sign request declined (-3) + "unsupported" text',
      Object.assign(new Error('Unsupported feature: user declined the sign request'), { code: MWA_NOT_SIGNED }),
    ],
    ['decline text only + "unsupported"', new Error('unsupported; the user declined')],
  ]
  it.each(declineWithUnsupportedText)('%s never falls back', async (_n, err) => {
    expect(isSignInUnsupported(err)).toBe(false)
    const d = deps({ signInWithWallet: vi.fn(async () => Promise.reject(err)) })
    const e = await signInWithSolana(d).catch((x: unknown) => x)
    expect(e).toBe(err)
    expect(isSignInDecline(e)).toBe(true)
    expect(d.signMessage).not.toHaveBeenCalled() // no second sheet
    expect(d.verify).not.toHaveBeenCalled()
  })

  it('explicit unsupported cases still fall back', () => {
    expect(isSignInUnsupported(new Error('Sign in result not retrieved.'))).toBe(true)
    expect(isSignInUnsupported(Object.assign(new Error('sign_in_payload is not supported'), { code: -2 }))).toBe(true)
    expect(isSignInUnsupported('Unsupported feature: solana:signInWithSolana')).toBe(true)
    expect(isSignInUnsupported(new Error('Connection closed'))).toBe(false)
  })

  it('the wallet-level text agrees for the association code', () => {
    expect(plainWalletError({ code: 'ERROR_ASSOCIATION_CANCELLED' })).toBe(WALLET_DECLINED)
    expect(plainWalletError({ message: 'Association cancelled by user' })).toBe(WALLET_DECLINED)
  })

  it('other wallet failures do not fall back either', async () => {
    for (const err of [
      Object.assign(new Error('wallet not found'), { code: 'ERROR_WALLET_NOT_FOUND' }),
      new Error('Connection closed: broken pipe'),
    ]) {
      const d = deps({ signInWithWallet: vi.fn(async () => Promise.reject(err)) })
      await expect(signInWithSolana(d)).rejects.toBe(err)
      expect(d.signMessage).not.toHaveBeenCalled()
      expect(d.verify).not.toHaveBeenCalled()
    }
  })
})
