// T-PD-12: what a wallet returned, checked by structure instead of byte for byte. Phantom adds instructions before
// signing (a compute budget, Lighthouse assertions), so the returned bytes may differ from what was built. They are
// accepted only when:
//   - the version, the fee payer (the wallet, the only signer) and the blockhash are ours;
//   - every one of our instructions is there, unchanged (program, accounts with their roles, data), in order;
//   - every added instruction is the Compute Budget program or Lighthouse, nothing else;
//   - the compute budget holds only a unit limit and a unit price, each at most once, and a priority fee of at most
//     MAX_PRIORITY_FEE_LAMPORTS;
//   - no account is writable that was not writable in ours, and no address lookup table is used.
// Anything else is refused and described in plain words, so a refusal can be diagnosed on the phone. Pure.

import {
  COMPUTE_BUDGET_PROGRAM,
  LIGHTHOUSE_PROGRAM,
  MAX_PRIORITY_FEE_LAMPORTS,
  priorityFeeLamports,
  readComputeBudget,
} from './compute-budget'
import { bytesEqual, decodeMessage, type PlainInstruction, type PlainMessage, TxShapeError } from './tx-shape'

const NAMES: Record<string, string> = {
  '11111111111111111111111111111111': 'the System Program',
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: 'the Associated Token Account program',
  [COMPUTE_BUDGET_PROGRAM]: 'the Compute Budget program',
  [LIGHTHOUSE_PROGRAM]: 'the Lighthouse program',
  Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo: 'the Memo program',
  MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr: 'the Memo program',
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: 'the Token Program',
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: 'the Token-2022 Program',
}

/** A program in plain words; an unknown one by the start and end of its id. */
export function programName(program: string): string {
  return NAMES[program] ?? `an unknown program (${program.slice(0, 4)}…${program.slice(-4)})`
}

const ADDABLE = new Set([COMPUTE_BUDGET_PROGRAM, LIGHTHOUSE_PROGRAM])
/** Solana's default unit limit when none is set: 200,000 per instruction, at most 1,400,000. */
const defaultLimit = (n: number) => Math.min(200_000 * n, 1_400_000)

function sameInstruction(a: PlainInstruction, b: PlainInstruction): boolean {
  return (
    a.program === b.program &&
    bytesEqual(a.data, b.data) &&
    a.accounts.length === b.accounts.length &&
    a.accounts.every(
      (x, k) => x.address === b.accounts[k]!.address && x.signer === b.accounts[k]!.signer && x.writable === b.accounts[k]!.writable,
    )
  )
}

/**
 * Null when `returned` may be sent in place of `built` for `wallet`; otherwise what the wallet changed, in plain words
 * ("it added an instruction for the System Program"). The signature is checked separately, over `returned`.
 */
export function checkWalletReturn(built: Uint8Array, returned: Uint8Array, wallet: string): string | null {
  const ours = decodeMessage(built)
  let got: PlainMessage
  try {
    got = decodeMessage(returned)
  } catch (e) {
    if (e instanceof TxShapeError && /lookup table/.test(e.detail)) return 'it used an address lookup table'
    return 'what it returned could not be read'
  }
  if (got.version !== ours.version) return 'it changed the transaction version'
  if (got.feePayer !== wallet) return 'it changed the fee payer'
  if (got.signers.length !== 1 || got.signers[0] !== wallet) return 'it added a signer'
  if (got.blockhash !== ours.blockhash) return 'it changed the blockhash'

  let j = 0
  for (const ix of got.instructions) {
    if (j < ours.instructions.length && sameInstruction(ix, ours.instructions[j]!)) j++
    else if (ADDABLE.has(ix.program)) continue
    else if (ours.instructions.slice(j).some((o) => o.program === ix.program)) return 'it changed or removed one of our instructions'
    else return `it added an instruction for ${programName(ix.program)}`
  }
  if (j !== ours.instructions.length) return 'it changed or removed one of our instructions'

  const writableBefore = new Set(ours.accounts.filter((a) => a.writable).map((a) => a.address))
  const newlyWritable = got.accounts.find((a) => a.writable && !writableBefore.has(a.address))
  if (newlyWritable) {
    const by = got.instructions.find((ix) => ix.accounts.some((a) => a.address === newlyWritable.address))
    return by ? `it made another account writable, for ${programName(by.program)}` : 'it made another account writable'
  }

  let limit: number | null = null
  let price: bigint | null = null
  for (const ix of got.instructions) {
    if (ix.program !== COMPUTE_BUDGET_PROGRAM) continue
    const v = ix.accounts.length === 0 ? readComputeBudget(ix.data) : null
    if (v === null) return 'it added a compute budget setting the app does not accept'
    if ('limit' in v) {
      if (limit !== null) return 'it set the compute budget twice'
      limit = v.limit
    } else {
      if (price !== null) return 'it set the compute budget twice'
      price = v.price
    }
  }
  const units = limit ?? defaultLimit(got.instructions.filter((ix) => ix.program !== COMPUTE_BUDGET_PROGRAM).length)
  if (price !== null && priorityFeeLamports(units, price) > MAX_PRIORITY_FEE_LAMPORTS)
    return 'it set a priority fee above 0.0001 SOL'
  return null
}
