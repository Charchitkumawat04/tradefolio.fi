// T-PD-14 P1.3: the recipient and the price are pinned in the build.
import { createHash } from 'node:crypto'

import { afterEach, describe, expect, it } from 'vitest'

import { checkRestartFee, RestartFeeRefused } from '@/features/capital/restart-fee'
import { labelAddress } from '@/features/capital/test-keys'
import { JUPITER_V6_PROGRAM } from '@/features/swap/jupiter-idl'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import { checkInstructions, PaymentStopped, PINNED_MINT, SUBSCRIPTION_PRICE_BASE_UNITS } from './instructions'
import { payeeDigest } from './payee'

const WALLET = labelAddress('payee test payer')
const PAYEE = labelAddress('the merchant')
const OTHER = labelAddress('someone else entirely')
const NOW = 1_800_000_000
const REF = labelAddress('payee test reference')
const hex = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex')

async function body(over: Record<string, unknown> = {}, recipient: string = PAYEE) {
  return {
    amount: '12000000',
    amount_display: '12.00',
    auto_renew: false,
    decimals: 6,
    memo: `tradefolio.fi subscription ${REF}`,
    mint: PINNED_MINT,
    period_days: 30,
    recipient,
    recipient_token_account: await deriveAssociatedTokenAddress(recipient, PINNED_MINT),
    reference: REF,
    reference_expires_ts: NOW + 1800,
    token_symbol: 'USDC',
    ...over,
  }
}
async function fee(recipient: string = PAYEE) {
  return {
    amount: '5.00',
    base_units: '5000000',
    currency: 'USDC',
    decimals: 6,
    mint: PINNED_MINT,
    recipient,
    recipient_token_account: await deriveAssociatedTokenAddress(recipient, PINNED_MINT),
  }
}

const saved = process.env.EXPO_PUBLIC_PAYEE_SHA256
afterEach(() => {
  process.env.EXPO_PUBLIC_PAYEE_SHA256 = saved
})

describe('T-PD-14 P1.3: the payee digest', () => {
  it('is the hex SHA-256 of the base58 address', async () => {
    expect(await payeeDigest(PAYEE)).toBe(hex(PAYEE))
  })

  it('the subscription: paid only to the pinned payee', async () => {
    const ctx = { nowSec: NOW, payeeSha256: hex(PAYEE), wallet: WALLET }
    await expect(checkInstructions(await body(), ctx)).resolves.toMatchObject({ recipient: PAYEE })
    await expect(checkInstructions(await body({}, OTHER), ctx)).rejects.toThrow(new PaymentStopped('payee'))
  })

  it('no pin in the build: no payment at all (fails closed)', async () => {
    await expect(checkInstructions(await body(), { nowSec: NOW, payeeSha256: null, wallet: WALLET })).rejects.toThrow(
      new PaymentStopped('payee'),
    )
  })

  it('the pin is read from EXPO_PUBLIC_PAYEE_SHA256 when not passed', async () => {
    process.env.EXPO_PUBLIC_PAYEE_SHA256 = hex(PAYEE)
    await expect(checkInstructions(await body(), { nowSec: NOW, wallet: WALLET })).resolves.toMatchObject({ recipient: PAYEE })
    process.env.EXPO_PUBLIC_PAYEE_SHA256 = hex(OTHER)
    await expect(checkInstructions(await body(), { nowSec: NOW, wallet: WALLET })).rejects.toThrow(PaymentStopped)
  })

  it('the restart fee: paid only to the pinned payee', async () => {
    const ctx = { journey: 2, payeeSha256: hex(PAYEE), wallet: WALLET }
    await expect(checkRestartFee(await fee(), ctx)).resolves.toMatchObject({ recipient: PAYEE })
    await expect(checkRestartFee(await fee(OTHER), ctx)).rejects.toThrow(RestartFeeRefused)
    await expect(checkRestartFee(await fee(), { ...ctx, payeeSha256: null })).rejects.toThrow(RestartFeeRefused)
  })
})

describe('T-PD-14 P1.3: the price is exact', () => {
  it('the subscription is exactly 12 USDC: 11 USDC is refused, as is 12.000001', async () => {
    expect(SUBSCRIPTION_PRICE_BASE_UNITS).toBe(12_000_000n)
    const ctx = { nowSec: NOW, payeeSha256: hex(PAYEE), wallet: WALLET }
    await expect(checkInstructions(await body({ amount: '11000000', amount_display: '11.00' }), ctx)).rejects.toThrow(
      new PaymentStopped('amount'),
    )
    await expect(checkInstructions(await body({ amount: '12000001', amount_display: '12.000001' }), ctx)).rejects.toThrow(
      new PaymentStopped('amount'),
    )
  })
})

describe('T-PD-14 P1.3: a known program id, the mint or the payer is never the recipient', () => {
  it.each([JUPITER_V6_PROGRAM, PINNED_MINT, WALLET])('refuses %s', async (r: string) => {
    const ctx = { nowSec: NOW, payeeSha256: hex(r), wallet: WALLET }
    await expect(checkInstructions(await body({}, r), ctx)).rejects.toThrow(new PaymentStopped('recipient'))
  })
})
