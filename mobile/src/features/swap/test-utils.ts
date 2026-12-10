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
import { parseOrder, type JupiterOrder } from './jupiter'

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

export function appendAccount(m: MutableMessage, address: string): number {
  const existing = m.staticAccounts.indexOf(address as Address)
  if (existing >= 0) return existing
  m.staticAccounts.push(address as Address)
  return m.staticAccounts.length - 1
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
