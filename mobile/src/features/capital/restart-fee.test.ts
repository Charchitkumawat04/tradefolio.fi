// T-PD-13: the 5 USDC restart fee, as the challenge states it, checked by the app before the wallet opens.
import { createHash } from 'node:crypto'

import { beforeEach, describe, expect, it } from 'vitest'

import { PINNED_MINT } from '@/features/subscription/instructions'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import { checkRestartFee, RESTART_FEE_BASE_UNITS, RestartFeeRefused } from './restart-fee'
import { labelAddress } from './test-keys'

const WALLET = labelAddress('user wallet')
const RECIPIENT = labelAddress('recipient')
// T-PD-14 P1.3: the build pins the payee; these tests pay this recipient.
beforeEach(() => {
  process.env.EXPO_PUBLIC_PAYEE_SHA256 = createHash('sha256').update(RECIPIENT, 'utf8').digest('hex')
})

async function fee(over: Record<string, unknown> = {}) {
  return {
    amount: '5.00',
    base_units: '5000000',
    currency: 'USDC',
    decimals: 6,
    mint: PINNED_MINT,
    recipient: RECIPIENT,
    recipient_token_account: await deriveAssociatedTokenAddress(RECIPIENT, PINNED_MINT),
    ...over,
  }
}

describe('T-PD-13: the restart fee', () => {
  it('is exactly 5 USDC', () => {
    expect(RESTART_FEE_BASE_UNITS).toBe(5_000_000n)
  })

  it('journey 2 and later: accepted when it is exactly 5 USDC of native USDC to the recipient’s own USDC account', async () => {
    const f = await checkRestartFee(await fee(), { journey: 2, wallet: WALLET })
    expect(f).toEqual({
      amount: 5_000_000n,
      decimals: 6,
      mint: PINNED_MINT,
      recipient: RECIPIENT,
      recipientTokenAccount: await deriveAssociatedTokenAddress(RECIPIENT, PINNED_MINT),
      source: await deriveAssociatedTokenAddress(WALLET, PINNED_MINT),
    })
  })

  it('journey 1 is free: no fee; a fee asked for journey 1 is refused', async () => {
    expect(await checkRestartFee(null, { journey: 1, wallet: WALLET })).toBeNull()
    await expect(checkRestartFee(await fee(), { journey: 1, wallet: WALLET })).rejects.toThrow(RestartFeeRefused)
  })

  it('journey 2 with no fee (switched off on the server) is a free restart', async () => {
    expect(await checkRestartFee(null, { journey: 2, wallet: WALLET })).toBeNull()
    expect(await checkRestartFee(undefined, { journey: 3, wallet: WALLET })).toBeNull()
  })

  it.each<[string, Record<string, unknown>]>([
    ['another amount in base units', { base_units: '5000001' }],
    ['a larger amount', { amount: '50.00', base_units: '50000000' }],
    ['a shown amount that differs', { amount: '0.50' }],
    ['another currency', { currency: 'USDT' }],
    ['another mint', { mint: labelAddress('other mint') }],
    ['other decimals', { decimals: 9 }],
    ['the wallet itself as recipient', { recipient: WALLET }],
    ['the mint as recipient', { recipient: PINNED_MINT }],
    ['a program as recipient', { recipient: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' }],
    ['a recipient that is not an address', { recipient: 'not-an-address' }],
    ['a token account that is not the recipient’s own', { recipient_token_account: labelAddress('attacker ata') }],
    ['base units as a number', { base_units: 5_000_000 }],
  ])('refuses %s, before the wallet opens', async (_n, over) => {
    await expect(checkRestartFee(await fee(over), { journey: 2, wallet: WALLET })).rejects.toThrow(RestartFeeRefused)
  })

  it('refuses a fee that is not an object', async () => {
    await expect(checkRestartFee('5', { journey: 2, wallet: WALLET })).rejects.toThrow(RestartFeeRefused)
  })
})
