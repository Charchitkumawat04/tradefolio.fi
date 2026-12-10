// Test helpers (not shipped logic): build orders from recorded fixtures and craft hostile variants of the recorded
// transactions by decoding, mutating and re-encoding them. The hostile variants are SYNTHETIC; the base transactions
// are the recorded ones in __fixtures__.

import {
  type Address,
  getBase64Decoder,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getCompiledTransactionMessageEncoder,
  getTransactionDecoder,
  getTransactionEncoder,
  type Transaction,
} from '@solana/kit'

import { afterEach, beforeEach, vi } from 'vitest'

import { fixtures, RECORDED_TAKER } from './__fixtures__'
import { parseLookupTable } from './alt'
import { createIntent, MAINNET_CLUSTER_ID, type SwapIntent } from './intent'
import { parseOrder, type JupiterOrder } from './jupiter'
import { tokenByMint } from './tokens'
import type { LookupTableLoader } from './verify'

export { RECORDED_TAKER }
export const WALLET = RECORDED_TAKER
export const ATTACKER = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin'
export const FOREIGN_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' // a real mint that is not on the allow-list

export type RawOrder = Record<string, unknown> & { transaction: string; inputMint: string; outputMint: string }

export const rawSolUsdc = fixtures.orderSolUsdcMetis as unknown as RawOrder
export const rawUsdcSol = fixtures.orderUsdcSolMetis as unknown as RawOrder

export function orderOf(raw: Record<string, unknown>, receivedAtMs = 0, taker = WALLET): JupiterOrder {
  return parseOrder(raw, { inputMint: String(raw.inputMint), outputMint: String(raw.outputMint), taker }, receivedAtMs)
}

type Compiled = ReturnType<ReturnType<typeof getCompiledTransactionMessageDecoder>['decode']>
export type MutableMessage = {
  -readonly [K in keyof Compiled]: Compiled[K]
} & {
  staticAccounts: Address[]
  instructions: { programAddressIndex: number; accountIndices?: number[]; data?: Uint8Array }[]
}

export function decodeMessage(raw: RawOrder): { message: MutableMessage; signatures: Record<string, unknown> } {
  const tx = getTransactionDecoder().decode(getBase64Encoder().encode(raw.transaction))
  // Only v0 / legacy messages are used here; the decoder's union also contains v1, which has no `instructions`.
  const message = getCompiledTransactionMessageDecoder().decode(tx.messageBytes) as unknown as MutableMessage
  const clone = {
    ...message,
    instructions: message.instructions.map((ix) => ({
      ...ix,
      accountIndices: ix.accountIndices ? [...ix.accountIndices] : undefined,
      data: ix.data ? new Uint8Array(ix.data) : undefined,
    })),
    staticAccounts: [...message.staticAccounts],
  } as MutableMessage
  return { message: clone, signatures: { ...tx.signatures } }
}

// Re-encode a mutated message into a new raw order (same quote fields, different transaction bytes).
export function withMessage(
  raw: RawOrder,
  mutate: (m: MutableMessage) => void,
  signatures?: Record<string, Uint8Array | null>,
): RawOrder {
  const { message } = decodeMessage(raw)
  mutate(message)
  const messageBytes = getCompiledTransactionMessageEncoder().encode(message as never)
  const sigs =
    signatures ??
    Object.fromEntries(
      message.staticAccounts.slice(0, message.header.numSignerAccounts).map((k) => [k, null as Uint8Array | null]),
    )
  const wire = getTransactionEncoder().encode({ messageBytes, signatures: sigs } as never)
  return { ...raw, transaction: getBase64Decoder().decode(wire) }
}

// Adds a static account in the right privilege section (writable non-signers before read-only non-signers) and shifts
// every instruction index at or after the insertion point, including lookup-loaded indices (which follow the static
// keys). Returns the new index; an address already static is returned as is.
export function appendAccount(m: MutableMessage, address: string, writable = false): number {
  const existing = m.staticAccounts.indexOf(address as Address)
  if (existing >= 0) return existing
  const n = m.staticAccounts.length
  const at = writable ? n - m.header.numReadonlyNonSignerAccounts : n
  m.staticAccounts.splice(at, 0, address as Address)
  if (!writable) m.header = { ...m.header, numReadonlyNonSignerAccounts: m.header.numReadonlyNonSignerAccounts + 1 }
  for (const ix of m.instructions) {
    if (ix.programAddressIndex >= at) ix.programAddressIndex += 1
    if (ix.accountIndices) ix.accountIndices = ix.accountIndices.map((i) => (i >= at ? i + 1 : i))
  }
  return at
}

export function jupiterIx(m: MutableMessage) {
  const i = m.instructions.find((x) => m.staticAccounts[x.programAddressIndex] === JUPITER_PROGRAM)
  if (!i) throw new Error('no jupiter instruction')
  return i
}
const JUPITER_PROGRAM = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'

// The resolved address behind a message index (static or lookup-loaded), using the recorded lookup tables.
export function addressAt(m: MutableMessage, index: number): string {
  if (index < m.staticAccounts.length) return m.staticAccounts[index]!
  const lookups =
    (
      m as unknown as {
        addressTableLookups?: { lookupTableAddress: string; writableIndexes: number[]; readonlyIndexes: number[] }[]
      }
    ).addressTableLookups ?? []
  const flat: string[] = []
  for (const l of lookups) for (const k of l.writableIndexes) flat.push(RECORDED_TABLES.get(l.lookupTableAddress)![k]!)
  for (const l of lookups) for (const k of l.readonlyIndexes) flat.push(RECORDED_TABLES.get(l.lookupTableAddress)![k]!)
  return flat[index - m.staticAccounts.length]!
}

// Message index of an address (static or lookup-loaded).
export function indexOfAddress(m: MutableMessage, address: string): number {
  const total = m.staticAccounts.length + 256
  for (let i = 0; i < total; i++) {
    try {
      if (addressAt(m, i) === address) return i
    } catch {
      break
    }
  }
  return -1
}

export function systemTransfer(lamports: bigint): Uint8Array {
  const data = new Uint8Array(12)
  const view = new DataView(data.buffer)
  view.setUint32(0, 2, true)
  view.setBigUint64(4, lamports, true)
  return data
}

export function fakeSign(tx: Transaction, wallet = WALLET): Transaction {
  return {
    messageBytes: tx.messageBytes,
    signatures: { [wallet]: new Uint8Array(64).fill(7) },
  } as unknown as Transaction
}

// The swap kill switch is OFF by default (flags.ts). Test files that exercise the enabled flow turn it on for each
// test and restore the environment afterwards. kill-switch.test.ts covers the default-off behaviour.
export function enableSwapFlagForTests(): void {
  beforeEach(() => {
    vi.stubEnv('EXPO_PUBLIC_SWAP_ENABLED', 'true')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })
}

// Lookup tables recorded read-only from mainnet (getMultipleAccounts, base64): __fixtures__/rpc_alts*.json.
type RecordedRpc = {
  request: { params: [string[], unknown] }
  response: { result: { value: ({ owner: string; data: [string, string] } | null)[] } }
}
export const RECORDED_TABLES: ReadonlyMap<string, readonly string[]> = (() => {
  const out = new Map<string, readonly string[]>()
  for (const rec of [fixtures.rpcAlts, fixtures.rpcAlts2] as unknown as RecordedRpc[]) {
    rec.request.params[0].forEach((address, i) => {
      const v = rec.response.result.value[i]
      if (v)
        out.set(
          address,
          parseLookupTable({ data: new Uint8Array(getBase64Encoder().encode(v.data[0])), owner: v.owner }),
        )
    })
  }
  return out
})()

export const recordedTables: LookupTableLoader = async (addresses) => {
  const out = new Map<string, readonly string[]>()
  for (const a of addresses) {
    const t = RECORDED_TABLES.get(a)
    if (t) out.set(a, t)
  }
  return out
}

export function intentFor(
  raw: Record<string, unknown>,
  opts: { wallet?: string; manualSlippageBps?: number } = {},
): SwapIntent {
  return createIntent({
    amountBase: BigInt(String(raw.inAmount)),
    clusterId: MAINNET_CLUSTER_ID,
    input: tokenByMint(raw.inputMint)!.symbol,
    manualSlippageBps: opts.manualSlippageBps,
    output: tokenByMint(raw.outputMint)!.symbol,
    wallet: opts.wallet ?? WALLET,
  })
}
