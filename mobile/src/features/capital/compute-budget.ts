// T-PD-12: our own compute budget on both wallet transactions, and the two programs a wallet may add before signing.
// Phantom adds a unit limit and a unit price only when a transaction has no SetComputeUnitPrice
// (docs.phantom.com/developer-powertools/solana-priority-fees: "An existing SetComputeUnitPrice instruction prevents
// automatic fee augmentation"), so we set both ourselves. Pure; no React imports.

import { address, type Instruction } from '@solana/kit'

export const COMPUTE_BUDGET_PROGRAM = 'ComputeBudget111111111111111111111111111111'
/**
 * Lighthouse, the assertion program wallets add to guard a transaction's outcome. Id from the program's own source,
 * github.com/Jac0xb/lighthouse (README "Addresses", mainnet-beta, and `declare_id!` in programs/lighthouse/src/lib.rs).
 */
export const LIGHTHOUSE_PROGRAM = 'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95'

/** Our unit price, in micro-lamports per compute unit: modest. */
export const UNIT_PRICE_MICROLAMPORTS = 50_000n
/**
 * Unit limits, with room for a wallet's Lighthouse assertions. T-PD-15: the SPL Memo program costs about 357 units per
 * byte (mainnet simulation, 2026-12-15: a 384-byte note used 137,167). At 100,000 the commitment ran out of units in
 * simulation, so Phantom could not simulate it and blocked the request ("This dApp could be malicious").
 */
export const COMMIT_UNIT_LIMIT = 300_000
export const PAY_UNIT_LIMIT = 200_000
/** T-PD-13: a restart commitment carries the 5 USDC fee transfer and the account create as well as its note. */
export const RESTART_UNIT_LIMIT = 400_000
/** The most priority fee the app accepts in what a wallet returns: 100,000 lamports = 0.0001 SOL. */
export const MAX_PRIORITY_FEE_LAMPORTS = 100_000n
/** Solana's base fee for one signature. */
export const BASE_FEE_LAMPORTS = 5_000n

const SET_UNIT_LIMIT = 2
const SET_UNIT_PRICE = 3

export function unitLimitData(units: number): Uint8Array {
  const out = new Uint8Array(5)
  out[0] = SET_UNIT_LIMIT
  new DataView(out.buffer).setUint32(1, units, true)
  return out
}

export function unitPriceData(microLamports: bigint): Uint8Array {
  const out = new Uint8Array(9)
  out[0] = SET_UNIT_PRICE
  new DataView(out.buffer).setBigUint64(1, microLamports, true)
  return out
}

/** limit × price, rounded up to whole lamports. */
export function priorityFeeLamports(units: number, microLamports: bigint): bigint {
  return (BigInt(units) * microLamports + 999_999n) / 1_000_000n
}

/** The whole fee our transaction costs with `units`: the base fee plus our priority fee. */
export function feeLamports(units: number): bigint {
  return BASE_FEE_LAMPORTS + priorityFeeLamports(units, UNIT_PRICE_MICROLAMPORTS)
}

/** SetComputeUnitLimit(units) then SetComputeUnitPrice(our price): put first in what we build. */
export function computeBudgetInstructions(units: number): Instruction[] {
  const programAddress = address(COMPUTE_BUDGET_PROGRAM)
  return [
    { data: unitLimitData(units), programAddress },
    { data: unitPriceData(UNIT_PRICE_MICROLAMPORTS), programAddress },
  ]
}

/** A Compute Budget instruction read back: a unit limit, a unit price, or anything else (null). */
export function readComputeBudget(data: Uint8Array): { limit: number } | { price: bigint } | null {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (data.length === 5 && data[0] === SET_UNIT_LIMIT) return { limit: v.getUint32(1, true) }
  if (data.length === 9 && data[0] === SET_UNIT_PRICE) return { price: v.getBigUint64(1, true) }
  return null
}
