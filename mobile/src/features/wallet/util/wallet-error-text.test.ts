import { describe, expect, it } from 'vitest'

import {
  isWalletDecline,
  MWA_AUTHORIZATION_FAILED,
  MWA_NOT_SIGNED,
  plainWalletError,
  WALLET_DECLINED,
  WALLET_GENERIC,
  WALLET_NOT_FOUND,
  WALLET_SESSION_ENDED,
  WALLET_WRONG_NETWORK,
} from './wallet-error-text'

describe('plainWalletError', () => {
  it('maps MWA -3 (user declined to sign) to the plain decline sentence', () => {
    expect(WALLET_DECLINED).toBe('You declined in your wallet.')
    expect(plainWalletError({ code: MWA_NOT_SIGNED, message: '-3/sign request declined' })).toBe(WALLET_DECLINED)
    expect(plainWalletError({ code: 'ERROR_ASSOCIATION_CANCELLED', message: 'cancelled' })).toBe(WALLET_DECLINED)
    expect(isWalletDecline({ code: -3 })).toBe(true)
  })

  it('recognises a decline reported only as text', () => {
    expect(plainWalletError(new Error('User rejected the request'))).toBe(WALLET_DECLINED)
    expect(plainWalletError('sign request declined')).toBe(WALLET_DECLINED)
  })

  it('tells the user to switch network when the wallet is on a different one', () => {
    expect(WALLET_WRONG_NETWORK).toBe(
      'Your wallet is on a different network. Switch it to Solana mainnet (or devnet for testing) and try again.',
    )
    for (const m of [
      'wallet is not in Testnet mode',
      'cluster mismatch',
      'chain mismatch between app and wallet',
      'wrong network',
      'Unsupported cluster',
    ]) {
      expect(plainWalletError({ code: MWA_AUTHORIZATION_FAILED, message: m })).toBe(WALLET_WRONG_NETWORK)
      expect(plainWalletError(new Error(m))).toBe(WALLET_WRONG_NETWORK)
    }
  })

  it('handles the other MWA cases plainly', () => {
    expect(plainWalletError({ code: 'ERROR_WALLET_NOT_FOUND' })).toBe(WALLET_NOT_FOUND)
    expect(plainWalletError({ code: MWA_AUTHORIZATION_FAILED, message: 'authorization failed' })).toBe(
      WALLET_SESSION_ENDED,
    )
  })

  it('never shows raw error text for an unknown failure', () => {
    expect(plainWalletError(new Error('java.lang.IllegalStateException at x.y.z'))).toBe(WALLET_GENERIC)
    expect(plainWalletError(undefined)).toBe(WALLET_GENERIC)
    expect(plainWalletError(null)).toBe(WALLET_GENERIC)
    expect(isWalletDecline(new Error('boom'))).toBe(false)
  })
})
