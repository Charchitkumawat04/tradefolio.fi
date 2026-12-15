import { describe, expect, it } from 'vitest'

import { parsePendingTx } from './pending-tx'

describe('T-PD-17 (a): the reviewed fee and payee are kept with the record', () => {
  const base = {
    blockhash: '11111111111111111111111111111111',
    createdAtMs: 1,
    kind: 'capital',
    refusedCode: null,
    signature: '5'.repeat(88),
    stage: 'sent',
    wallet: 'W'.repeat(44),
  }
  const cap = { amountMicroUsd: 1_000_000, endsJourney: 1, journey: 2, nonce: 'abcdef0123456789' }
  it('a paid restart keeps its fee and payee; a free one keeps null; an older record has neither', () => {
    const fee = { recipient: 'F'.repeat(44), units: '5000000' }
    expect(parsePendingTx(JSON.stringify({ ...base, capital: { ...cap, restartFee: fee } }))?.capital?.restartFee).toEqual(fee)
    expect(parsePendingTx(JSON.stringify({ ...base, capital: { ...cap, restartFee: null } }))?.capital?.restartFee).toBeNull()
    expect(parsePendingTx(JSON.stringify({ ...base, capital: cap }))?.capital).not.toHaveProperty('restartFee')
  })
  it('a malformed fee makes the record unreadable, never free', () => {
    expect(parsePendingTx(JSON.stringify({ ...base, capital: { ...cap, restartFee: { recipient: 'x', units: '5' } } }))).toBeNull()
  })
})
