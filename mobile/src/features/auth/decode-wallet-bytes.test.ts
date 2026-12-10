import { describe, expect, it } from 'vitest'

import { decodeWalletBytes } from './sign-in'

// Device finding (production, Phantom): @wallet-ui/react-native-kit 4.4.2 `convertSignInResult` passes the wallet's
// base64 `signed_message` / `signature` strings through `TextEncoder`, so the app received base64 text as bytes.

const enc = (s: string) => new TextEncoder().encode(s)
const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const MESSAGE = enc('tradefolio.fi wants you to sign in with your Solana account:\nabc\n\nNonce: 00ff')
const SIG = Uint8Array.from({ length: 64 }, (_, i) => (i * 37 + 11) % 256)

describe('decodeWalletBytes', () => {
  it('decodes the kit shape: base64 text bytes of the signed message', () => {
    expect(decodeWalletBytes(enc(toB64(MESSAGE)))).toEqual(MESSAGE)
  })

  it('decodes a base64 signature back to 64 raw bytes', () => {
    const out = decodeWalletBytes(enc(toB64(SIG)))
    expect(out.length).toBe(64)
    expect(out).toEqual(SIG)
  })

  it('decodes unpadded base64url (the MWA fallback encoding)', () => {
    const url = toB64(MESSAGE).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(decodeWalletBytes(enc(url))).toEqual(MESSAGE)
  })

  it('passes raw bytes through unchanged (a kit that already decodes)', () => {
    expect(decodeWalletBytes(MESSAGE)).toBe(MESSAGE)
    expect(decodeWalletBytes(SIG)).toBe(SIG)
  })

  it('passes through text that is not valid base64', () => {
    const odd = enc('abcde')
    expect(decodeWalletBytes(odd)).toBe(odd)
    const empty = new Uint8Array()
    expect(decodeWalletBytes(empty)).toBe(empty)
  })
})
