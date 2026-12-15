// T-PD-13: the journey 2+ commitment carries the 5 USDC restart fee in the same transaction as its note.
import { getCompiledTransactionMessageDecoder, getCompiledTransactionMessageEncoder, getU64Decoder, getUtf8Decoder } from '@solana/kit'
import { describe, expect, it } from 'vitest'

import { PINNED_MINT } from '@/features/subscription/instructions'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import { COMPUTE_BUDGET_PROGRAM, RESTART_UNIT_LIMIT, unitLimitData, unitPriceData, UNIT_PRICE_MICROLAMPORTS } from './compute-budget'
import { assertCommitmentShape, buildCommitmentTransaction, MEMO_PROGRAM } from './memo-tx'
import type { RestartFee } from './restart-fee'
import { labelAddress, labelBlockhash } from './test-keys'
import { ASSOCIATED_TOKEN_PROGRAM, SYSTEM_PROGRAM, TOKEN_PROGRAM } from './token-transfer'
import { decodeMessage, TxShapeError } from './tx-shape'
import { checkWalletReturn } from './wallet-return'

const WALLET = labelAddress('user wallet')
const RECIPIENT = labelAddress('recipient')
const LIFETIME = { blockhash: labelBlockhash('restart'), lastValidBlockHeight: 300_000_000n }
const MEMO = 'tradefolio.fi paper capital commitment\nJourney: 2'

async function fee(): Promise<RestartFee> {
  return {
    amount: 5_000_000n,
    decimals: 6,
    mint: PINNED_MINT,
    recipient: RECIPIENT,
    recipientTokenAccount: await deriveAssociatedTokenAddress(RECIPIENT, PINNED_MINT),
    source: await deriveAssociatedTokenAddress(WALLET, PINNED_MINT),
  }
}

describe('T-PD-13: the restart commitment transaction', () => {
  it('is: our compute budget, the idempotent create of the recipient USDC account, exactly 5 USDC, then the note', async () => {
    const f = await fee()
    const b = buildCommitmentTransaction({ fee: f, lifetime: LIFETIME, memo: MEMO, wallet: WALLET })
    const m = decodeMessage(b.messageBytes)
    expect(m.feePayer).toBe(WALLET)
    expect(m.signers).toEqual([WALLET])
    expect(m.instructions.map((ix) => ix.program)).toEqual([
      COMPUTE_BUDGET_PROGRAM,
      COMPUTE_BUDGET_PROGRAM,
      ASSOCIATED_TOKEN_PROGRAM,
      TOKEN_PROGRAM,
      MEMO_PROGRAM,
    ])
    const [limit, price, create, transfer, memo] = m.instructions
    expect(limit!.data).toEqual(unitLimitData(RESTART_UNIT_LIMIT))
    expect(price!.data).toEqual(unitPriceData(UNIT_PRICE_MICROLAMPORTS))
    expect(create!.accounts.map((a) => a.address)).toEqual([
      WALLET,
      f.recipientTokenAccount,
      RECIPIENT,
      PINNED_MINT,
      SYSTEM_PROGRAM,
      TOKEN_PROGRAM,
    ])
    expect([...create!.data]).toEqual([1])
    expect(transfer!.accounts.map((a) => a.address)).toEqual([f.source, PINNED_MINT, f.recipientTokenAccount, WALLET])
    expect(transfer!.data[0]).toBe(12) // transferChecked
    expect(getU64Decoder().decode(transfer!.data.slice(1, 9))).toBe(5_000_000n)
    expect(transfer!.data[9]).toBe(6)
    expect(memo!.accounts).toEqual([])
    expect(getUtf8Decoder().decode(memo!.data)).toBe(MEMO)
  })

  it('without a fee, journey 1 (or the fee switched off) is the note alone, as before', () => {
    const b = buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: WALLET })
    expect(decodeMessage(b.messageBytes).instructions.map((ix) => ix.program)).toEqual([
      COMPUTE_BUDGET_PROGRAM,
      COMPUTE_BUDGET_PROGRAM,
      MEMO_PROGRAM,
    ])
  })

  type M = { staticAccounts: string[]; instructions: { programAddressIndex: number; accountIndices?: number[]; data?: Uint8Array }[] }
  async function tampered(mutate: (m: M) => void) {
    const f = await fee()
    const b = buildCommitmentTransaction({ fee: f, lifetime: LIFETIME, memo: MEMO, wallet: WALLET })
    const m = structuredClone(getCompiledTransactionMessageDecoder().decode(b.messageBytes)) as unknown as M
    mutate(m)
    const bytes = new Uint8Array(getCompiledTransactionMessageEncoder().encode(m as never))
    return { b, bytes, check: () => assertCommitmentShape(bytes, { fee: f, memo: MEMO, wallet: WALLET }) }
  }

  it.each<[string, (m: M) => void]>([
    ['a larger amount', (m) => (m.instructions[3]!.data![1] = 0xff)],
    ['other decimals', (m) => (m.instructions[3]!.data![9] = 9)],
    ['a transfer to another account', (m) => (m.staticAccounts[m.instructions[3]!.accountIndices![2]!] = labelAddress('attacker ata'))],
    ['the transfer removed', (m) => void m.instructions.splice(3, 1)],
    ['the create removed', (m) => void m.instructions.splice(2, 1)],
    ['other memo text', (m) => (m.instructions[4]!.data = new TextEncoder().encode('tradefolio.fi paper capital commitment\nJourney: 9'))],
  ])('refuses %s, by its own exact shape and by the wallet-return check', async (_n, mutate) => {
    const t = await tampered(mutate)
    expect(t.check).toThrow(TxShapeError)
    expect(checkWalletReturn(t.b.messageBytes, t.bytes, WALLET)).not.toBeNull()
  })

  it('a fee transaction is refused where no fee was asked for, and the note alone where a fee was', async () => {
    const f = await fee()
    const withFee = buildCommitmentTransaction({ fee: f, lifetime: LIFETIME, memo: MEMO, wallet: WALLET })
    const without = buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: WALLET })
    expect(() => assertCommitmentShape(withFee.messageBytes, { memo: MEMO, wallet: WALLET })).toThrow(TxShapeError)
    expect(() => assertCommitmentShape(without.messageBytes, { fee: f, memo: MEMO, wallet: WALLET })).toThrow(TxShapeError)
  })

  it('refuses a fee of any other amount at build time', async () => {
    const f = { ...(await fee()), amount: 5_000_001n }
    expect(() => buildCommitmentTransaction({ fee: f, lifetime: LIFETIME, memo: MEMO, wallet: WALLET })).toThrow(TxShapeError)
  })
})
