// T-PD-30 (finding 1, app): immediately before the wallet opens for a restart, a fresh note is asked for. A hold, or any
// difference from the reviewed note, stops before signing; the cached note is never signed on its own word.

import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/features/data/api'

import { heldRestart, type Challenge } from './capital-api'
import { recheckRestart, sameQuote } from './restart-recheck'
import { labelAddress } from './test-keys'
import { ShowAgain } from './wallet-flow'

const FEE = {
  amount: 5_000_000n,
  decimals: 6,
  mint: labelAddress('usdc mint'),
  recipient: labelAddress('fee recipient'),
  recipientTokenAccount: labelAddress('fee recipient ata'),
  source: labelAddress('wallet ata'),
}

const REVIEWED: Challenge = {
  amountMicroUsd: 1_000_000_000,
  endsJourney: 1,
  expiresTs: 1_800_000_900,
  journey: 2,
  memo: 'the note',
  nonce: '0123456789abcdef0123456789abcdef',
  restartFee: FEE,
}

describe('recheckRestart', () => {
  it('the same quote again: the wallet may open', async () => {
    const fetchFresh = vi.fn(async () => ({ ...REVIEWED, restartFee: { ...FEE } }))
    await expect(recheckRestart(REVIEWED, fetchFresh)).resolves.toBeUndefined()
    expect(fetchFresh).toHaveBeenCalledTimes(1)
  })

  it('409 RESTART_FEE_UNMATCHED: rethrown as the hold, so the screen shows the held receipt', async () => {
    const hold = new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x', null, { current_journey: 1, signature: labelAddress('receipt') })
    const e = await recheckRestart(REVIEWED, async () => Promise.reject(hold)).catch((x: unknown) => x)
    expect(e).toBe(hold)
    expect(heldRestart(e)).toEqual({ currentJourney: 1, signature: labelAddress('receipt') })
  })

  it.each([
    ['nonce', { nonce: 'fedcba9876543210fedcba9876543210' }],
    ['note', { memo: 'another note' }],
    ['amount', { amountMicroUsd: 2_000_000_000 }],
    ['journey', { journey: 3, endsJourney: 2 }],
    ['expiry', { expiresTs: 1_800_001_800 }],
    ['fee amount', { restartFee: { ...FEE, amount: 6_000_000n } }],
    ['payee', { restartFee: { ...FEE, recipient: labelAddress('someone else') } }],
    ['payee account', { restartFee: { ...FEE, recipientTokenAccount: labelAddress('other ata') } }],
    ['fee dropped', { restartFee: null }],
  ] as const)('a different %s: ShowAgain (review the new note), never sign', async (_n, over) => {
    const e = await recheckRestart(REVIEWED, async () => ({ ...REVIEWED, ...over }) as Challenge).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ShowAgain)
  })

  it('a failed fetch stops before signing', async () => {
    const net = new ApiError(0, 'NETWORK', 'x')
    await expect(recheckRestart(REVIEWED, async () => Promise.reject(net))).rejects.toBe(net)
  })

  it('a first journey (no restart, no fee) is not asked again', async () => {
    const fetchFresh = vi.fn(async () => REVIEWED)
    await recheckRestart({ ...REVIEWED, endsJourney: null, journey: 1, restartFee: null }, fetchFresh)
    expect(fetchFresh).not.toHaveBeenCalled()
  })

  it('sameQuote: a fee on one side only is different', () => {
    expect(sameQuote({ ...REVIEWED, restartFee: null }, REVIEWED)).toBe(false)
    expect(sameQuote({ ...REVIEWED, restartFee: undefined }, { ...REVIEWED, restartFee: null })).toBe(true)
  })
})
