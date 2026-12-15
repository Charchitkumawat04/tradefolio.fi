import { describe, expect, it } from 'vitest'

import { LIGHTHOUSE_PROGRAM } from '@/features/capital/compute-budget'

import { isAcceptableRecipient } from './instructions'

describe('T-PD-17: Lighthouse is a known program, never a payee', () => {
  it('the Lighthouse program id is refused as a recipient of the payment or the restart fee', () => {
    expect(isAcceptableRecipient(LIGHTHOUSE_PROGRAM, 'So11111111111111111111111111111111111111112')).toBe(false)
  })
})
