// T-PD-12: what a wallet (Phantom) may add to our transaction before signing, and what it may never change.
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  type Blockhash,
  compileTransaction,
  createTransactionMessage,
  getCompiledTransactionMessageDecoder,
  getCompiledTransactionMessageEncoder,
  type Instruction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit'
import { describe, expect, it } from 'vitest'

import {
  COMPUTE_BUDGET_PROGRAM,
  computeBudgetInstructions,
  LIGHTHOUSE_PROGRAM,
  COMMIT_UNIT_LIMIT,
  MAX_PRIORITY_FEE_LAMPORTS,
  PAY_UNIT_LIMIT,
  RESTART_UNIT_LIMIT,
  priorityFeeLamports,
  unitLimitData,
  unitPriceData,
  UNIT_PRICE_MICROLAMPORTS,
} from './compute-budget'
import { buildCommitmentTransaction, MAX_COMMITMENT_BYTES, MEMO_PROGRAM } from './memo-tx'
import { labelAddress, labelBlockhash } from './test-keys'
import { checkWalletReturn, programName } from './wallet-return'

const WALLET = labelAddress('user wallet')
const LIFETIME = { blockhash: labelBlockhash('recent'), lastValidBlockHeight: 300_000_000n }
const MEMO = 'tradefolio.fi paper capital commitment\nWallet: x'
const ours = () => buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: WALLET })

const cb = (data: Uint8Array): Instruction => ({ data, programAddress: address(COMPUTE_BUDGET_PROGRAM) })
const lighthouse = (accounts: Instruction['accounts'] = []): Instruction => ({
  accounts,
  data: new Uint8Array([9, 1, 2, 3]),
  programAddress: address(LIGHTHOUSE_PROGRAM),
})
const memoIx = (text = MEMO): Instruction => ({ data: new TextEncoder().encode(text), programAddress: address(MEMO_PROGRAM) })

/** A message as a wallet might return it: `ixs` in this order, same fee payer and blockhash unless overridden. */
function returned(ixs: Instruction[], over: { feePayer?: string; blockhash?: string } = {}): Uint8Array {
  const m = pipe(
    createTransactionMessage({ version: 0 }),
    (x) => setTransactionMessageFeePayer(address(over.feePayer ?? WALLET), x),
    (x) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: (over.blockhash ?? LIFETIME.blockhash) as Blockhash, lastValidBlockHeight: 1n },
        x,
      ),
    (x) => appendTransactionMessageInstructions(ixs, x),
  )
  return new Uint8Array(compileTransaction(m).messageBytes)
}
const OURS = () => [...computeBudgetInstructions(COMMIT_UNIT_LIMIT), memoIx()]
const check = (bytes: Uint8Array) => checkWalletReturn(ours().messageBytes, bytes, WALLET)

describe('T-PD-12: our own compute budget', () => {
  it('a unit limit and a modest unit price come first in what we build', () => {
    const [limit, price] = computeBudgetInstructions(100_000)
    expect(limit!.data).toEqual(unitLimitData(100_000))
    expect(price!.data).toEqual(unitPriceData(UNIT_PRICE_MICROLAMPORTS))
    expect(unitLimitData(100_000)).toEqual(new Uint8Array([2, 0xa0, 0x86, 0x01, 0x00]))
    expect(unitPriceData(50_000n)).toEqual(new Uint8Array([3, 0x50, 0xc3, 0, 0, 0, 0, 0, 0]))
  })
  it('the priority fee is limit × price, and ours is far under the cap', () => {
    expect(priorityFeeLamports(100_000, 50_000n)).toBe(5_000n)
    expect(priorityFeeLamports(200_000, UNIT_PRICE_MICROLAMPORTS)).toBeLessThan(MAX_PRIORITY_FEE_LAMPORTS)
    expect(MAX_PRIORITY_FEE_LAMPORTS).toBe(100_000n)
  })
})

describe('T-PD-12: what the wallet returned is checked by structure, not bytes', () => {
  it('accepts our transaction unchanged', () => {
    expect(check(ours().messageBytes)).toBeNull()
  })
  it('accepts Lighthouse assertions added at the end, reading any account', () => {
    expect(check(returned([...OURS(), lighthouse()]))).toBeNull()
    const read = [{ address: labelAddress('some token account'), role: AccountRole.READONLY }]
    expect(check(returned([...OURS(), lighthouse(read), lighthouse([{ address: address(WALLET), role: AccountRole.READONLY }])]))).toBeNull()
  })
  it('accepts Lighthouse before, between or after our instructions, as long as ours stay in order', () => {
    const [l, p, memo] = OURS() as [Instruction, Instruction, Instruction]
    expect(check(returned([lighthouse(), l, p, lighthouse(), memo]))).toBeNull()
  })

  it.each<[string, () => Uint8Array, RegExp]>([
    ['a System transfer', () => returned([...OURS(), { accounts: [{ address: address(WALLET), role: AccountRole.WRITABLE_SIGNER }, { address: labelAddress('thief'), role: AccountRole.WRITABLE }], data: new Uint8Array([2, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), programAddress: address('11111111111111111111111111111111') }]), /System Program/],
    ['a Token instruction', () => returned([...OURS(), { data: new Uint8Array([12]), programAddress: address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') }]), /Token Program/],
    ['an Associated Token instruction', () => returned([...OURS(), { data: new Uint8Array([1]), programAddress: address('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL') }]), /Associated Token Account program/],
    ['an unknown program', () => returned([...OURS(), { data: new Uint8Array([1]), programAddress: labelAddress('mystery') }]), /an unknown program \(\w{4}…\w{4}\)/],
    ['a second memo', () => returned([...OURS(), memoIx('another note')]), /Memo program/],
  ])('refuses an added instruction: %s, naming the program', (_n, make, named) => {
    expect(check(make())).toMatch(named)
  })

  it.each<[string, () => Uint8Array, RegExp]>([
    ['our memo text changed', () => returned([...computeBudgetInstructions(COMMIT_UNIT_LIMIT), memoIx('changed')]), /changed or removed/],
    ['our memo removed', () => returned(computeBudgetInstructions(COMMIT_UNIT_LIMIT)), /changed or removed/],
    ['our instructions reordered', () => returned([memoIx(), ...computeBudgetInstructions(COMMIT_UNIT_LIMIT)]), /changed or removed/],
    ['another fee payer', () => returned(OURS(), { feePayer: labelAddress('sponsor') }), /fee payer/],
    ['another blockhash', () => returned(OURS(), { blockhash: labelBlockhash('other') }), /blockhash/],
    [
      'an extra signer',
      () => returned([...OURS(), lighthouse([{ address: labelAddress('co-signer'), role: AccountRole.READONLY_SIGNER }])]),
      /signer/,
    ],
    [
      'an extra writable account',
      () => returned([...OURS(), lighthouse([{ address: labelAddress('log pda'), role: AccountRole.WRITABLE }])]),
      /writable, for the Lighthouse program/,
    ],
    ['a second unit price (ours replaced)', () => returned([...OURS(), cb(unitPriceData(60_000n))]), /compute budget/],
    ['a heap frame request', () => returned([...OURS(), cb(new Uint8Array([1, 0, 0, 1, 0]))]), /compute budget/],
    ['a compute budget instruction naming accounts', () => returned([...OURS(), { ...cb(unitLimitData(1)), accounts: [{ address: address(WALLET), role: AccountRole.READONLY }] }]), /compute budget/],
    ['bytes that do not decode', () => new Uint8Array([1, 2, 3]), /could not be read/],
  ])('refuses %s', (_n, make, why) => {
    expect(check(make())).toMatch(why)
  })

  it('caps the priority fee: our limit and price unchanged is fine; a wallet price above the cap is refused', () => {
    // Without our own price, a wallet may set one; at most MAX_PRIORITY_FEE_LAMPORTS for the limit in force.
    const builtNoPrice = returned([cb(unitLimitData(100_000)), memoIx()])
    const at = MAX_PRIORITY_FEE_LAMPORTS * 1_000_000n / 100_000n
    expect(checkWalletReturn(builtNoPrice, returned([cb(unitLimitData(100_000)), memoIx(), cb(unitPriceData(at))]), WALLET)).toBeNull()
    expect(
      checkWalletReturn(builtNoPrice, returned([cb(unitLimitData(100_000)), memoIx(), cb(unitPriceData(at + 1n))]), WALLET),
    ).toMatch(/priority fee above 0\.0001 SOL/)
  })

  it('refuses address lookup tables', () => {
    const m = structuredClone(getCompiledTransactionMessageDecoder().decode(ours().messageBytes)) as never as Record<string, unknown>
    m.addressTableLookups = [{ lookupTableAddress: labelAddress('alt'), readonlyIndexes: [0], writableIndexes: [] }]
    expect(check(new Uint8Array(getCompiledTransactionMessageEncoder().encode(m as never)))).toMatch(/lookup table/)
  })

  it('names programs in plain words', () => {
    expect(programName(COMPUTE_BUDGET_PROGRAM)).toBe('the Compute Budget program')
    expect(programName(LIGHTHOUSE_PROGRAM)).toBe('the Lighthouse program')
  })
})

describe('T-PD-15: the unit limits cover what Solana measured', () => {
  // Mainnet simulation, 2026-12-15: a 384-byte commitment note used 137,167 units (about 357 per byte). At 100,000
  // (T-PD-12) the Memo program ran out (exceeded CUs meter), so the wallet could not simulate it and blocked the request.
  const PER_BYTE = 360
  it('the commitment limit covers the largest note the app accepts, with room for wallet assertions', () => {
    expect(COMMIT_UNIT_LIMIT).toBeGreaterThanOrEqual(Math.ceil(1.5 * PER_BYTE * MAX_COMMITMENT_BYTES))
    expect(COMMIT_UNIT_LIMIT).toBeGreaterThan(137_167 * 2)
  })
  it('the restart limit adds the fee transfer and the account create', () => {
    expect(RESTART_UNIT_LIMIT).toBeGreaterThanOrEqual(COMMIT_UNIT_LIMIT + 60_000)
  })
  it('every priority fee stays under the cap', () => {
    for (const u of [COMMIT_UNIT_LIMIT, RESTART_UNIT_LIMIT, PAY_UNIT_LIMIT])
      expect(priorityFeeLamports(u, UNIT_PRICE_MICROLAMPORTS)).toBeLessThanOrEqual(MAX_PRIORITY_FEE_LAMPORTS)
  })
})
