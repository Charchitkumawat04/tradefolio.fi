// Pre-sign checks on the order's base64 transaction (ADR 0004 §3.3; T-A5-03; rebuilt in T-A5-05 for T-A6-03 SW-01,
// SW-02, SW-03, SW-06). Fails CLOSED: any doubt is SwapError('VERIFY_FAILED') with a non-sensitive reason code, and
// nothing is sent to the wallet. This is the app's own check; it does not replace the wallet's approval sheet or the
// independent security review.
//
// In order:
//  1. intent binding: the order's wallet, pair and exact-in amount are the ones the user asked for (SwapIntent);
//     router `metis` only; gas-sponsored orders are refused;
//  2. the transaction decodes (v0 or legacy, size-capped), has exactly one signer slot, the wallet's, unsigned, and the
//     wallet pays the fee;
//  3. lookup tables are resolved from mainnet state the app reads itself (never from Jupiter) and every account of the
//     message is resolved with its privileges (alt.ts); unknown / inactive / out-of-bounds / aliased fails;
//  4. every top-level instruction is from an allow-listed program in an allow-listed shape:
//       System: one Transfer wallet → wallet's wrapped-SOL account (SOL input only);
//       SPL Token: SyncNative / CloseAccount of that wrapped-SOL account, back to the wallet;
//       Associated Token: create / create-idempotent of the wallet's own account for one of the swap's two mints;
//       Compute Budget: exactly one unit limit (bounded) and exactly one nonzero unit price, optional data-size limit;
//       Jupiter v6: exactly one exact-in v2 route, decoded and validated positionally (route.ts);
//  5. amounts: wire in_amount = order inAmount = intent amount; wrap = in_amount for SOL; quoted out within 0.05% of the
//     order; wire slippage ≤ the user's selection and ≤ the 1% release cap; platform fee = the order's, ≤ the cap, to a
//     verified recipient; positive slippage must be 0; the enforceable minimum is computed from the wire values;
//  6. priority fee from the explicit limit × price is under the cap.

import {
  type Address,
  getAddressEncoder,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getProgramDerivedAddress,
  getTransactionDecoder,
  type Transaction,
} from '@solana/kit'

import { resolveMessageAccounts, type CompiledLookup, type ResolvedAccount } from './alt'
import { SwapError, verifyFail } from './errors'
import { MAINNET_CLUSTER_ID, RELEASE_MAX_SLIPPAGE_BPS, type SwapIntent } from './intent'
import type { JupiterOrder } from './jupiter'
import { JUPITER_V6_PROGRAM } from './jupiter-idl'
import { decodeRouteData, TOKEN_2022_PROGRAM, TOKEN_PROGRAM, validateRouteAccounts, type DecodedRoute } from './route'
import { SOL_MINT, tokenByMint, USDC_MINT } from './tokens'

export { JUPITER_V6_PROGRAM, TOKEN_PROGRAM }
export const SYSTEM_PROGRAM = '11111111111111111111111111111111'
export const COMPUTE_BUDGET_PROGRAM = 'ComputeBudget111111111111111111111111111111'
export const ASSOCIATED_TOKEN_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'

const MAX_TX_BYTES = 1232
const SIGNATURE_FEE_LAMPORTS = 5_000n
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 2_039_280n // rent-exempt minimum for a 165-byte token account
export const MAX_COMPUTE_UNITS = 1_400_000n
export const MAX_PRIORITY_FEE_LAMPORTS = 5_000_000n // 0.005 SOL
const QUOTED_OUT_TOLERANCE_DIVISOR = 2000n // 0.05%

export type LookupTableLoader = (addresses: string[]) => Promise<ReadonlyMap<string, readonly string[]>>

export interface VerifiedTransaction {
  transaction: Transaction // decoded, unsigned, ready for the wallet
  messageBytes: Uint8Array // the exact message the wallet must sign
  recentBlockhash: string
  signatureFeeLamports: bigint
  priorityFeeLamports: bigint
  computeUnitLimit: bigint
  rentLamports: bigint // token-account rent the transaction pays (creating a missing associated token account)
  wrapLamports: bigint // SOL moved into the wrapped-SOL account (the swap input when paying in SOL)
  // Decoded from the wire instruction (these, not Jupiter's JSON, are what the review shows as limits):
  inAmount: bigint
  quotedOutAmount: bigint
  slippageBps: number
  platformFeeBps: number
  feeMint: string | null
  minOutAmount: bigint // the enforceable minimum the user receives, net of an output-side platform fee
  routeKind: DecodedRoute['kind']
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export async function deriveAssociatedTokenAddress(owner: string, mint: string, tokenProgram = TOKEN_PROGRAM) {
  const enc = getAddressEncoder()
  const [pda] = await getProgramDerivedAddress({
    programAddress: ASSOCIATED_TOKEN_PROGRAM as Address,
    seeds: [enc.encode(owner as Address), enc.encode(tokenProgram as Address), enc.encode(mint as Address)],
  })
  return pda
}

// Known-answer test for the PDA derivation (SHA-256 via crypto.subtle on the device). Public addresses from the
// recorded fixtures: the token accounts of the recorded taker. A missing or wrong digest fails as ATA_DERIVE.
const ATA_KAT = {
  owner: 'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS',
  usdc: '7dQmths1cyCQ4xaC5KcVfXz4BvVWtnHc3hcgnfnE1PBx',
  wsol: 'CDpxuy4Liae8HPUKA788gLi3QRgnH17PEEip2zem8hHw',
}
let ataSelfTest: Promise<void> | null = null

export function assertAtaDerivationWorks(): Promise<void> {
  ataSelfTest ??= (async () => {
    const [usdc, wsol] = await Promise.all([
      deriveAssociatedTokenAddress(ATA_KAT.owner, USDC_MINT),
      deriveAssociatedTokenAddress(ATA_KAT.owner, SOL_MINT),
    ])
    if (usdc !== ATA_KAT.usdc || wsol !== ATA_KAT.wsol) throw new Error('known-answer mismatch')
  })()
  return ataSelfTest.catch((error: unknown) => {
    ataSelfTest = null
    verifyFail('ATA_DERIVE', error instanceof Error ? error.message : 'derivation failed')
  })
}

async function derive(owner: string, mint: string, tokenProgram = TOKEN_PROGRAM): Promise<string> {
  try {
    return await deriveAssociatedTokenAddress(owner, mint, tokenProgram)
  } catch {
    return verifyFail('ATA_DERIVE', 'token account address could not be derived')
  }
}

export function decodeOrderTransaction(base64: string): Transaction {
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(getBase64Encoder().encode(base64))
  } catch {
    return verifyFail('DECODE', 'transaction is not valid base64')
  }
  if (bytes.length === 0 || bytes.length > MAX_TX_BYTES) verifyFail('DECODE', 'transaction size is out of range')
  try {
    return getTransactionDecoder().decode(bytes)
  } catch {
    return verifyFail('DECODE', 'transaction does not decode')
  }
}

function readU64(bytes: Uint8Array, offset: number, reason: 'SYSTEM' | 'COMPUTE'): bigint {
  if (offset + 8 > bytes.length) verifyFail(reason, 'instruction data too short')
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getBigUint64(offset, true)
}

function readU32(bytes: Uint8Array, offset: number, reason: 'SYSTEM' | 'COMPUTE'): number {
  if (offset + 4 > bytes.length) verifyFail(reason, 'instruction data too short')
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true)
}

// floor(quoted × (10000 − slippage) / 10000), then minus an output-side platform fee rounded UP, so the shown minimum
// is never above what the instruction enforces. The fee semantics are not proven for every route; rounding the fee up
// and subtracting it keeps the displayed minimum a lower bound (see the T-A5-05 handoff).
export function enforceableMinimum(args: {
  quotedOut: bigint
  slippageBps: number
  platformFeeBps: number
  feeOnOutput: boolean
}): bigint {
  const afterSlippage = (args.quotedOut * BigInt(10_000 - args.slippageBps)) / 10_000n
  if (!args.feeOnOutput || args.platformFeeBps === 0) return afterSlippage
  const fee = (afterSlippage * BigInt(args.platformFeeBps) + 9_999n) / 10_000n
  return afterSlippage - fee
}

export async function verifyOrderTransaction(input: {
  order: JupiterOrder
  intent: SwapIntent
  loadLookupTables: LookupTableLoader
}): Promise<VerifiedTransaction> {
  const { order, intent, loadLookupTables } = input
  const wallet = intent.wallet

  // 1. Intent binding (SW-02), router and sponsorship.
  if (intent.clusterId !== MAINNET_CLUSTER_ID) throw new SwapError('WRONG_CLUSTER', 'intent is not mainnet')
  if (order.inputMint !== intent.inputMint || order.outputMint !== intent.outputMint)
    verifyFail('INTENT', 'order pair differs from the request')
  if (!tokenByMint(order.inputMint) || !tokenByMint(order.outputMint)) verifyFail('INTENT', 'mint outside allow-list')
  if (order.inAmount !== intent.amountBase) verifyFail('AMOUNT', 'order amount differs from the request')
  if (order.router !== 'metis') verifyFail('ROUTER', 'router cannot be verified')
  if (order.gasless || (order.signatureFeePayer !== null && order.signatureFeePayer !== wallet)) {
    // Jupiter sponsors gas for wallets with very little SOL; the fee payer is then not the user. We do not sign that.
    throw new SwapError('INSUFFICIENT_SOL_FEES', 'order is gas-sponsored, fee payer is not the wallet')
  }
  if (order.slippageBps > intent.slippage.capBps || order.slippageBps > RELEASE_MAX_SLIPPAGE_BPS)
    verifyFail('SLIPPAGE', 'order slippage above the selection or the release cap')
  if (order.transactionVersion !== null && order.transactionVersion !== 0) verifyFail('DECODE', 'transaction version')

  // 2. Decode, signer slots.
  const tx = decodeOrderTransaction(order.transaction)
  let msg: ReturnType<ReturnType<typeof getCompiledTransactionMessageDecoder>['decode']>
  try {
    msg = getCompiledTransactionMessageDecoder().decode(tx.messageBytes)
  } catch {
    return verifyFail('DECODE', 'message does not decode')
  }
  if (msg.version !== 0 && msg.version !== 'legacy') verifyFail('DECODE', 'message version is not supported')
  const m = msg as typeof msg & {
    staticAccounts: readonly string[]
    instructions: readonly { programAddressIndex: number; accountIndices?: readonly number[]; data?: Uint8Array }[]
    addressTableLookups?: readonly CompiledLookup[]
    lifetimeToken: string
  }
  const keys = m.staticAccounts
  if (keys[0] !== wallet) verifyFail('SIGNERS', 'fee payer is not the connected wallet')
  if (m.header.numSignerAccounts !== 1 || m.header.numReadonlySignerAccounts !== 0)
    verifyFail('SIGNERS', 'transaction needs another signer')
  const sigKeys = Object.keys(tx.signatures)
  if (sigKeys.length !== 1 || sigKeys[0] !== wallet) verifyFail('SIGNERS', 'signature slots do not match the wallet')
  if (tx.signatures[wallet as Address] !== null) verifyFail('SIGNERS', 'transaction arrives already signed')

  // 3. Derivations (with a known-answer self-test) and lookup-table resolution.
  await assertAtaDerivationWorks()
  const wsolAta = await derive(wallet, SOL_MINT)
  const usdcAta = await derive(wallet, USDC_MINT)
  const wantIn = intent.inputMint === SOL_MINT ? wsolAta : usdcAta
  const wantOut = intent.outputMint === SOL_MINT ? wsolAta : usdcAta
  const walletSensitive = new Set<string>([
    wallet,
    wsolAta,
    usdcAta,
    await derive(wallet, SOL_MINT, TOKEN_2022_PROGRAM),
    await derive(wallet, USDC_MINT, TOKEN_2022_PROGRAM),
  ])

  const lookups = m.addressTableLookups ?? []
  let tables: ReadonlyMap<string, readonly string[]> = new Map()
  if (lookups.length > 0) {
    try {
      tables = await loadLookupTables(lookups.map((l) => l.lookupTableAddress))
    } catch (error) {
      if (error instanceof SwapError) throw error
      verifyFail('ALT_FETCH', 'lookup tables could not be read')
    }
  }
  const resolved: ResolvedAccount[] = resolveMessageAccounts({
    header: m.header,
    lookups,
    staticAccounts: keys,
    tables,
  })
  const acct = (index: number, reason: 'SYSTEM' | 'TOKEN' | 'ATA' | 'ROUTE_ACCOUNTS'): ResolvedAccount => {
    const a = resolved[index]
    if (!a) return verifyFail(reason, 'account index out of range')
    return a
  }

  // 4. Instructions.
  let wrapLamports = 0n
  let rentLamports = 0n
  let computeUnits: bigint | null = null
  let computePrice: bigint | null = null
  let dataSizeLimits = 0
  let route: DecodedRoute | null = null
  let syncNative = false
  let closeWsol = false
  let systemTransfers = 0

  for (const ix of m.instructions) {
    const program = keys[ix.programAddressIndex]
    if (program === undefined) return verifyFail('PROGRAM', 'program account is not static')
    const data = ix.data ? new Uint8Array(ix.data) : new Uint8Array(0)
    const accIdx = ix.accountIndices ?? []

    switch (program) {
      case COMPUTE_BUDGET_PROGRAM: {
        const kind = data[0]
        if (accIdx.length !== 0) verifyFail('COMPUTE', 'compute-budget instruction with accounts')
        if (kind === 2 && data.length === 5) {
          if (computeUnits !== null) verifyFail('COMPUTE', 'duplicate compute-unit limit')
          computeUnits = BigInt(readU32(data, 1, 'COMPUTE'))
        } else if (kind === 3 && data.length === 9) {
          if (computePrice !== null) verifyFail('COMPUTE', 'duplicate compute-unit price')
          computePrice = readU64(data, 1, 'COMPUTE')
        } else if (kind === 4 && data.length === 5) {
          if (++dataSizeLimits > 1) verifyFail('COMPUTE', 'duplicate data-size limit')
        } else verifyFail('COMPUTE', 'unexpected compute-budget instruction')
        break
      }

      case SYSTEM_PROGRAM: {
        // Only Transfer (discriminator 2, u32 LE) from the wallet into its own wrapped-SOL account, at most once.
        if (data.length !== 12 || readU32(data, 0, 'SYSTEM') !== 2)
          verifyFail('SYSTEM', 'unexpected System instruction')
        if (accIdx.length !== 2) verifyFail('SYSTEM', 'System transfer account list')
        if (++systemTransfers > 1) verifyFail('SYSTEM', 'more than one System transfer')
        const from = acct(accIdx[0]!, 'SYSTEM')
        const to = acct(accIdx[1]!, 'SYSTEM')
        if (from.address !== wallet || !from.signer) verifyFail('SYSTEM', 'System transfer is not from the wallet')
        if (to.address !== wsolAta) verifyFail('SYSTEM', 'System transfer is not to the wallet’s wrapped-SOL account')
        wrapLamports += readU64(data, 4, 'SYSTEM')
        break
      }

      case TOKEN_PROGRAM: {
        const kind = data[0]
        if (kind === 17 && data.length === 1) {
          if (accIdx.length !== 1 || acct(accIdx[0]!, 'TOKEN').address !== wsolAta)
            verifyFail('TOKEN', 'SyncNative on an unexpected account')
          syncNative = true
        } else if (kind === 9 && data.length === 1) {
          if (accIdx.length !== 3) verifyFail('TOKEN', 'CloseAccount account list')
          const [a, dest, owner] = accIdx.map((i) => acct(i, 'TOKEN').address)
          if (a !== wsolAta || dest !== wallet || owner !== wallet)
            verifyFail('TOKEN', 'CloseAccount on an unexpected account or destination')
          closeWsol = true
        } else {
          verifyFail('TOKEN', 'unexpected SPL Token instruction')
        }
        break
      }

      case ASSOCIATED_TOKEN_PROGRAM: {
        if (!(data.length === 0 || (data.length === 1 && (data[0] === 0 || data[0] === 1))))
          verifyFail('ATA', 'unexpected associated-token instruction')
        if (accIdx.length !== 6) verifyFail('ATA', 'associated-token account list')
        const [payer, ata, owner, mint, system, token] = accIdx.map((i) => acct(i, 'ATA').address)
        if (payer !== wallet || owner !== wallet) verifyFail('ATA', 'associated-token account is not the wallet’s own')
        if (mint !== intent.inputMint && mint !== intent.outputMint) verifyFail('ATA', 'mint is not one of the swap’s')
        if (system !== SYSTEM_PROGRAM || token !== TOKEN_PROGRAM) verifyFail('ATA', 'associated-token programs differ')
        if (ata !== (mint === SOL_MINT ? wsolAta : usdcAta))
          verifyFail('ATA', 'associated-token address is not derived')
        rentLamports += TOKEN_ACCOUNT_RENT_LAMPORTS
        break
      }

      case JUPITER_V6_PROGRAM: {
        if (route) verifyFail('ROUTE_LAYOUT', 'more than one swap instruction')
        const decoded = decodeRouteData(data)
        await validateRouteAccounts(
          decoded,
          accIdx.map((i) => acct(i, 'ROUTE_ACCOUNTS')),
          {
            deriveAta: (owner, mint) => derive(owner, mint),
            feeMint: order.feeMint,
            inMint: intent.inputMint,
            outMint: intent.outputMint,
            wallet,
            walletSensitive,
            wantIn,
            wantOut,
          },
        )
        route = decoded
        break
      }

      default:
        verifyFail('PROGRAM', 'program is not allowed')
    }
  }

  if (!route) return verifyFail('ROUTE_LAYOUT', 'no swap instruction')
  const r: DecodedRoute = route

  // 5. Amounts, slippage, fee.
  if (r.inAmount !== order.inAmount || r.inAmount !== intent.amountBase)
    verifyFail('AMOUNT', 'swap input differs from the request')
  const tolerance =
    order.outAmount / QUOTED_OUT_TOLERANCE_DIVISOR > 1n ? order.outAmount / QUOTED_OUT_TOLERANCE_DIVISOR : 1n
  const diff =
    r.quotedOutAmount > order.outAmount ? r.quotedOutAmount - order.outAmount : order.outAmount - r.quotedOutAmount
  if (diff > tolerance) verifyFail('AMOUNT', 'swap quoted output differs from the order')
  if (r.slippageBps > intent.slippage.capBps || r.slippageBps > RELEASE_MAX_SLIPPAGE_BPS)
    verifyFail('SLIPPAGE', 'swap slippage above the selection or the release cap')
  if (r.platformFeeBps !== order.feeBps) verifyFail('FEE', 'swap platform fee differs from the order')
  if (r.positiveSlippageBps !== 0) verifyFail('POSITIVE_SLIPPAGE', 'positive slippage share is not supported')

  if (intent.inputMint === SOL_MINT) {
    if (wrapLamports !== r.inAmount) verifyFail('WRAP', 'wrapped SOL differs from the swap input')
  } else if (wrapLamports !== 0n) {
    verifyFail('WRAP', 'transaction moves SOL although the swap input is not SOL')
  }
  if (wrapLamports > 0n && !syncNative) verifyFail('WRAP', 'wrapped SOL is not synced')
  if ((wrapLamports > 0n || intent.outputMint === SOL_MINT) && !closeWsol)
    verifyFail('WRAP', 'wrapped-SOL account is not closed back to the wallet')

  // 6. Compute budget (SW-06): explicit, unique, bounded limit and a nonzero price.
  if (computeUnits === null || computePrice === null) verifyFail('COMPUTE', 'compute limit and price must be explicit')
  const units = computeUnits as bigint
  const price = computePrice as bigint
  if (units <= 0n || units > MAX_COMPUTE_UNITS) verifyFail('COMPUTE', 'compute-unit limit is out of range')
  if (price <= 0n) verifyFail('COMPUTE', 'compute-unit price is zero')
  const priorityFeeLamports = (units * price + 999_999n) / 1_000_000n
  if (priorityFeeLamports > MAX_PRIORITY_FEE_LAMPORTS) verifyFail('COMPUTE', 'priority fee is above the cap')

  const feeMint = r.platformFeeBps > 0 ? order.feeMint : null
  return {
    computeUnitLimit: units,
    feeMint,
    inAmount: r.inAmount,
    messageBytes: new Uint8Array(tx.messageBytes),
    minOutAmount: enforceableMinimum({
      feeOnOutput: feeMint === intent.outputMint,
      platformFeeBps: r.platformFeeBps,
      quotedOut: r.quotedOutAmount,
      slippageBps: r.slippageBps,
    }),
    platformFeeBps: r.platformFeeBps,
    priorityFeeLamports,
    quotedOutAmount: r.quotedOutAmount,
    recentBlockhash: m.lifetimeToken,
    rentLamports,
    routeKind: r.kind,
    signatureFeeLamports: SIGNATURE_FEE_LAMPORTS,
    slippageBps: r.slippageBps,
    transaction: tx,
    wrapLamports,
  }
}

// After the wallet signs: the message must be byte-identical to the one we verified and the only signature slot must
// be the wallet's, filled with 64 bytes. Ed25519 validity is checked separately (signature.ts).
export function assertSignedMatchesVerified(signed: Transaction, verified: VerifiedTransaction, wallet: string): void {
  if (!bytesEqual(new Uint8Array(signed.messageBytes), verified.messageBytes))
    verifyFail('SIGNED_MISMATCH', 'the wallet returned a different message than the one verified')
  const keys = Object.keys(signed.signatures)
  if (keys.length !== 1 || keys[0] !== wallet) verifyFail('SIGNED_MISMATCH', 'unexpected signature slots')
  const sig = signed.signatures[wallet as Address]
  if (!sig || sig.length !== 64 || sig.every((b) => b === 0))
    verifyFail('SIGNED_MISMATCH', 'the wallet did not return a signature')
}
