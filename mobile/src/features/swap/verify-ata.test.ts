// Device addendum (T-A5-05): if the phone's SHA-256 (crypto.subtle.digest, used by PDA derivation) is missing or wrong,
// the verifier fails closed with reason ATA_DERIVE instead of a generic failure. Own file, so the self-test cache starts
// empty and the digest stub applies to the first derivation.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { SwapError } from './errors'
import { intentFor, orderOf, rawSolUsdc, recordedTables } from './test-utils'
import { assertAtaDerivationWorks, verifyOrderTransaction } from './verify'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDA derivation self-test', () => {
  it('a digest that returns wrong bytes fails as ATA_DERIVE', async () => {
    vi.spyOn(globalThis.crypto.subtle, 'digest').mockResolvedValue(new Uint8Array(32).fill(1).buffer)
    await expect(assertAtaDerivationWorks()).rejects.toMatchObject({ code: 'VERIFY_FAILED', reason: 'ATA_DERIVE' })
  })

  it('a missing digest fails the whole verification as ATA_DERIVE, and recovers once crypto works', async () => {
    vi.spyOn(globalThis.crypto.subtle, 'digest').mockRejectedValue(new Error('not implemented'))
    const err = await verifyOrderTransaction({
      intent: intentFor(rawSolUsdc),
      loadLookupTables: recordedTables,
      order: orderOf(rawSolUsdc),
    }).catch((e: SwapError) => e)
    expect((err as SwapError).reason).toBe('ATA_DERIVE')
    expect((err as SwapError).message).toMatch(/Code: ATA_DERIVE\.$/)
    vi.restoreAllMocks()
    await expect(assertAtaDerivationWorks()).resolves.toBeUndefined()
  })
})
