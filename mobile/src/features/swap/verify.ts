// Pre-sign checks on the order's base64 transaction (ADR 0004 §3.3, T-A5-03 §3). Fails CLOSED: any doubt is a
// SwapError('VERIFY_FAILED') and nothing is sent to the wallet. This is the app's own check; it does not replace
// the wallet's approval sheet or the independent security review (T-A6-03).
//
// What is checked, in order:
//  1. the order came from the router this app can verify (`metis`, the Jupiter v6 program) and is not gasless
//     (a sponsored transaction has a fee payer that is not the user);
//  2. the transaction decodes, is version 0 or legacy, has exactly one required signer and it is the wallet, and
//     the wallet is the fee payer;
//  3. every instruction belongs to an allow-listed program with an allow-listed shape:
//       - System: Transfer FROM the wallet TO the wallet's own wrapped-SOL token account, nothing else;
//       - SPL Token: SyncNative / CloseAccount on that wrapped-SOL account with the wallet as destination, nothing
//         else (so no Transfer, Approve, SetAuthority or any delegation);
//       - Associated Token Account: create / create-idempotent for the WALLET's own account with an allow-listed mint;
//       - Compute Budget: unit limit / price / data-size limit, with a cap on the implied priority fee;
//       - Jupiter v6 route: exactly one, with a known instruction layout (see below);
//  4. amounts: the wrap transfer equals the order's input for SOL and is zero otherwise; the Jupiter route's
//     in_amount equals the order's inAmount, its quoted out is within 0.05% of the order's outAmount, and its slippage
//     and platform-fee fields do not exceed the order's;
//  5. the Jupiter route references the wallet's own input and output token accounts (derived addresses), so the
//     output lands in the user's account for an allow-listed mint.
//
// Limits the reviewer should know: Jupiter's route instruction is opaque, so the check does not decode every pool
// account inside it; accounts loaded through address lookup tables are not resolved (instructions other than the
// Jupiter route must use static accounts, and the derived user accounts are expected to be static). The Jupiter
// instruction layouts below were read from recorded real orders (see __fixtures__) and are matched by their 8-byte
// discriminator; any other discriminator is rejected.

import {
  type Address,
  getAddressEncoder,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getProgramDerivedAddress,
  getTransactionDecoder,
  type Transaction,
} from '@solana/kit'

import { SwapError } from './errors'
import type { JupiterOrder } from './jupiter'
import { assertAllowedPair, SOL_MINT, tokenByMint } from './tokens'

export const SYSTEM_PROGRAM = '11111111111111111111111111111111'
export const COMPUTE_BUDGET_PROGRAM = 'ComputeBudget111111111111111111111111111111'
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const ASSOCIATED_TOKEN_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
export const JUPITER_V6_PROGRAM = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'

const MAX_TX_BYTES = 1232
const SIGNATURE_FEE_LAMPORTS = 5_000n
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 2_039_280n // rent-exempt minimum for a 165-byte token account
const MAX_COMPUTE_UNITS = 1_400_000n
export const MAX_PRIORITY_FEE_LAMPORTS = 5_000_000n // 0.005 SOL

// Jupiter v6 instruction discriminators seen in recorded orders (router `metis`).
const DISC_ROUTE_V2 = 'bb64facc31c4af14' // layout: disc(8) in_amount u64, quoted_out u64, slippage_bps u16, platform_fee_bps u16, ...
const DISC_SHARED_ROUTE_V2 = 'd19853937cfed8e9' // layout: disc(8) id u8, then the same fields

export interface VerifiedTransaction {
  transaction: Transaction // decoded, unsigned, ready for the wallet
  messageBytes: Uint8Array // the exact message the wallet must sign
  signatureFeeLamports: bigint
  priorityFeeLamports: bigint
  rentLamports: bigint // token-account rent the transaction pays (creating a missing associated token account)
  wrapLamports: bigint // SOL moved into the wrapped-SOL account (the swap input when paying in SOL)
}

function fail(reason: string): never {
  throw new SwapError('VERIFY_FAILED', reason)
}

function hex(bytes: Uint8Array, from: number, to: number): string {
  let out = ''
  for (let i = from; i < to; i++) out += (bytes[i] ?? 0).toString(16).padStart(2, '0')
  return out
}

function readU64(bytes: Uint8Array, offset: number): bigint {
  if (offset + 8 > bytes.length) fail('instruction data too short')
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getBigUint64(offset, true)
}

function readU32(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) fail('instruction data too short')
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true)
}

function readU16(bytes: Uint8Array, offset: number): number {
  if (offset + 2 > bytes.length) fail('instruction data too short')
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(offset, true)
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export async function deriveAssociatedTokenAddress(owner: string, mint: string): Promise<string> {
  const enc = getAddressEncoder()
  const [pda] = await getProgramDerivedAddress({
    programAddress: ASSOCIATED_TOKEN_PROGRAM as Address,
    seeds: [enc.encode(owner as Address), enc.encode(TOKEN_PROGRAM as Address), enc.encode(mint as Address)],
  })
  return pda
}

export function decodeOrderTransaction(base64: string): Transaction {
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(getBase64Encoder().encode(base64))
  } catch {
    return fail('transaction is not valid base64')
  }
  if (bytes.length === 0 || bytes.length > MAX_TX_BYTES) fail('transaction size is out of range')
  try {
    return getTransactionDecoder().decode(bytes)
  } catch {
    return fail('transaction does not decode')
  }
}

export async function verifyOrderTransaction(input: {
  order: JupiterOrder
  wallet: string
}): Promise<VerifiedTransaction> {
  const { order, wallet } = input

  // Mints again, at the point of signing (ADR 0004 §2: "checked again before signing").
  const { input: inToken, output: outToken } = assertAllowedPair(order.inputMint, order.outputMint)

  if (order.router !== 'metis') fail(`router ${order.router.slice(0, 16)} cannot be verified`)
  if (order.gasless || (order.signatureFeePayer !== null && order.signatureFeePayer !== wallet)) {
    // Jupiter sponsors gas for wallets with very little SOL; the fee payer is then not the user. We do not sign that.
    throw new SwapError('INSUFFICIENT_SOL_FEES', 'order is gas-sponsored, fee payer is not the wallet')
  }
  if (order.transactionVersion !== null && order.transactionVersion !== 0) fail('transaction version is not supported')

  const tx = decodeOrderTransaction(order.transaction)
  let msg: ReturnType<ReturnType<typeof getCompiledTransactionMessageDecoder>['decode']>
  try {
    msg = getCompiledTransactionMessageDecoder().decode(tx.messageBytes)
  } catch {
    return fail('message does not decode')
  }
  if (msg.version !== 0 && msg.version !== 'legacy') fail('message version is not supported')

  const keys = msg.staticAccounts as readonly string[]
  if (keys[0] !== wallet) fail('fee payer is not the connected wallet')
  if (msg.header.numSignerAccounts !== 1) fail('transaction needs more than one signer')
  const sigKeys = Object.keys(tx.signatures)
  if (sigKeys.length !== 1 || sigKeys[0] !== wallet) fail('signature slots do not match the wallet')
  if (tx.signatures[wallet as Address] !== null) fail('transaction arrives already signed')

  const wsolAta = await deriveAssociatedTokenAddress(wallet, SOL_MINT)
  const inAta = await deriveAssociatedTokenAddress(wallet, inToken.mint)
  const outAta = await deriveAssociatedTokenAddress(wallet, outToken.mint)

  let wrapLamports = 0n
  let rentLamports = 0n
  let computeUnits: bigint | null = null
  let computePrice: bigint | null = null
  let jupiterRoutes = 0
  let syncNative = false
  let closeWsol = false

  const idxToKey = (index: number, what: string): string => {
    const key = keys[index]
    if (key === undefined) return fail(`${what} uses an account loaded from a lookup table`)
    return key
  }

  for (const ix of msg.instructions) {
    const program = keys[ix.programAddressIndex]
    if (program === undefined) return fail('program account is not static')
    const data = ix.data ? new Uint8Array(ix.data) : new Uint8Array(0)
    const accIdx = ix.accountIndices ?? []

    switch (program) {
      case COMPUTE_BUDGET_PROGRAM: {
        const kind = data[0]
        if (kind === 2 && data.length === 5) computeUnits = BigInt(readU32(data, 1))
        else if (kind === 3 && data.length === 9) computePrice = readU64(data, 1)
        else if (kind === 4 && data.length === 5) {
          // loaded-accounts data size limit: harmless
        } else fail('unexpected compute-budget instruction')
        break
      }

      case SYSTEM_PROGRAM: {
        // Only Transfer (discriminator 2, u32 LE) from the wallet into its own wrapped-SOL account.
        if (data.length !== 12 || readU32(data, 0) !== 2) fail('unexpected System program instruction')
        if (accIdx.length !== 2) fail('System transfer account list')
        const from = idxToKey(accIdx[0]!, 'System transfer')
        const to = idxToKey(accIdx[1]!, 'System transfer')
        if (from !== wallet) fail('System transfer does not come from the wallet')
        if (to !== wsolAta) fail('System transfer goes somewhere other than the wallet’s own wrapped-SOL account')
        wrapLamports += readU64(data, 4)
        break
      }

      case TOKEN_PROGRAM: {
        const kind = data[0]
        if (kind === 17 && data.length === 1) {
          // SyncNative
          if (accIdx.length !== 1 || idxToKey(accIdx[0]!, 'SyncNative') !== wsolAta)
            fail('SyncNative on an unexpected account')
          syncNative = true
        } else if (kind === 9 && data.length === 1) {
          // CloseAccount: the wrapped-SOL account, rent and balance back to the wallet.
          if (accIdx.length !== 3) fail('CloseAccount account list')
          const acct = idxToKey(accIdx[0]!, 'CloseAccount')
          const dest = idxToKey(accIdx[1]!, 'CloseAccount')
          const owner = idxToKey(accIdx[2]!, 'CloseAccount')
          if (acct !== wsolAta || dest !== wallet || owner !== wallet)
            fail('CloseAccount on an unexpected account or destination')
          closeWsol = true
        } else {
          fail('unexpected SPL Token instruction (transfers, approvals and authority changes are refused)')
        }
        break
      }

      case ASSOCIATED_TOKEN_PROGRAM: {
        // create (empty data or [0]) or create-idempotent ([1]); RecoverNested and anything else are refused.
        if (!(data.length === 0 || (data.length === 1 && (data[0] === 0 || data[0] === 1))))
          fail('unexpected associated-token instruction')
        if (accIdx.length !== 6) fail('associated-token account list')
        const [payer, ata, owner, mint, system, token] = accIdx.map((i) => idxToKey(i, 'associated-token create'))
        if (payer !== wallet || owner !== wallet) fail('associated-token account is not the wallet’s own')
        if (!tokenByMint(mint)) fail('associated-token account for a mint outside the allow-list')
        if (system !== SYSTEM_PROGRAM || token !== TOKEN_PROGRAM) fail('associated-token programs differ')
        if (ata !== (await deriveAssociatedTokenAddress(wallet, mint!)))
          fail('associated-token address is not the derived one')
        rentLamports += TOKEN_ACCOUNT_RENT_LAMPORTS
        break
      }

      case JUPITER_V6_PROGRAM: {
        jupiterRoutes += 1
        if (jupiterRoutes > 1) fail('more than one swap instruction')
        const disc = hex(data, 0, 8)
        let base: number
        if (disc === DISC_ROUTE_V2) base = 8
        else if (disc === DISC_SHARED_ROUTE_V2) base = 9
        else return fail('swap instruction layout is not recognised')

        const inAmount = readU64(data, base)
        const quotedOut = readU64(data, base + 8)
        const slippageBps = readU16(data, base + 16)
        const platformFeeBps = readU16(data, base + 18)
        if (inAmount !== order.inAmount) fail('swap input amount differs from the order')
        const tolerance = order.outAmount / 2000n > 1n ? order.outAmount / 2000n : 1n
        const diff = quotedOut > order.outAmount ? quotedOut - order.outAmount : order.outAmount - quotedOut
        if (diff > tolerance) fail('swap quoted output differs from the order')
        if (slippageBps > order.slippageBps) fail('swap slippage exceeds the order’s')
        if (platformFeeBps > order.feeBps) fail('swap platform fee exceeds the order’s')

        // The route must touch the wallet's own input and output token accounts and be authorised by the wallet.
        const staticAccts = new Set(accIdx.map((i) => keys[i]).filter((k): k is string => k !== undefined))
        const wantIn = inToken.mint === SOL_MINT ? wsolAta : inAta
        const wantOut = outToken.mint === SOL_MINT ? wsolAta : outAta
        if (!staticAccts.has(wallet)) fail('swap does not involve the wallet')
        if (!staticAccts.has(wantIn)) fail('swap does not use the wallet’s input token account')
        if (!staticAccts.has(wantOut)) fail('swap does not pay into the wallet’s output token account')
        break
      }

      default:
        fail(`program ${program.slice(0, 8)}… is not allowed`)
    }
  }

  if (jupiterRoutes !== 1) fail('no swap instruction')

  if (inToken.mint === SOL_MINT) {
    if (wrapLamports !== order.inAmount) fail('wrapped SOL differs from the swap input')
  } else if (wrapLamports !== 0n) {
    fail('transaction moves SOL although the swap input is not SOL')
  }
  if (wrapLamports > 0n && !syncNative) fail('wrapped SOL is not synced')
  if ((wrapLamports > 0n || outToken.mint === SOL_MINT) && !closeWsol)
    fail('wrapped-SOL account is not closed back to the wallet')

  let priorityFeeLamports = 0n
  if (computePrice !== null) {
    const units = computeUnits ?? 200_000n
    if (units > MAX_COMPUTE_UNITS) fail('compute-unit limit is out of range')
    priorityFeeLamports = (units * computePrice + 999_999n) / 1_000_000n
    if (priorityFeeLamports > MAX_PRIORITY_FEE_LAMPORTS) fail('priority fee is above the cap')
  }

  return {
    messageBytes: new Uint8Array(tx.messageBytes),
    priorityFeeLamports,
    rentLamports,
    signatureFeeLamports: SIGNATURE_FEE_LAMPORTS,
    transaction: tx,
    wrapLamports,
  }
}

// After the wallet signs: the message must be byte-identical to the one we verified, the only signature slot must be
// the wallet's and it must be filled with a plausible 64-byte value. Returns nothing; throws VERIFY_FAILED otherwise.
export function assertSignedMatchesVerified(signed: Transaction, verified: VerifiedTransaction, wallet: string): void {
  if (!bytesEqual(new Uint8Array(signed.messageBytes), verified.messageBytes))
    fail('the wallet returned a different message than the one verified')
  const keys = Object.keys(signed.signatures)
  if (keys.length !== 1 || keys[0] !== wallet) fail('signed transaction has unexpected signature slots')
  const sig = signed.signatures[wallet as Address]
  if (!sig || sig.length !== 64 || sig.every((b) => b === 0)) fail('the wallet did not return a signature')
}
