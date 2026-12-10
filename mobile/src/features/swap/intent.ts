// The user's swap intent (T-A5-05, SW-02): created once when a quote is requested, frozen, and bound to both the parsed
// order and the decoded transaction. Nothing Jupiter returns can change it. Pure; no React imports.

import { SwapError } from './errors'
import { TOKENS, type TokenSymbol } from './tokens'

export const MAINNET_CLUSTER_ID = 'solana:mainnet'
// Independent release cap on slippage, in both modes (SW-03). Manual selections are capped at the same 1%.
export const RELEASE_MAX_SLIPPAGE_BPS = 100

export interface SwapIntent {
  readonly wallet: string
  readonly clusterId: string
  readonly input: TokenSymbol
  readonly output: TokenSymbol
  readonly inputMint: string
  readonly outputMint: string
  readonly amountBase: bigint
  readonly slippage: { readonly mode: 'auto' | 'manual'; readonly capBps: number }
}

export function createIntent(args: {
  wallet: string
  clusterId: string | null
  input: TokenSymbol
  output: TokenSymbol
  amountBase: bigint
  manualSlippageBps?: number
}): SwapIntent {
  if (args.clusterId !== MAINNET_CLUSTER_ID)
    throw new SwapError('WRONG_CLUSTER', `app cluster ${String(args.clusterId)}`)
  if (args.input === args.output) throw new SwapError('MINT_NOT_ALLOWED', 'same token on both sides')
  if (typeof args.amountBase !== 'bigint' || args.amountBase <= 0n) throw new SwapError('INVALID_AMOUNT')
  const manual = args.manualSlippageBps
  if (manual !== undefined && (!Number.isInteger(manual) || manual < 1 || manual > RELEASE_MAX_SLIPPAGE_BPS))
    throw new SwapError('SLIPPAGE_INVALID')
  return Object.freeze({
    amountBase: args.amountBase,
    clusterId: args.clusterId,
    input: args.input,
    inputMint: TOKENS[args.input].mint,
    output: args.output,
    outputMint: TOKENS[args.output].mint,
    slippage: Object.freeze(
      manual === undefined
        ? { capBps: RELEASE_MAX_SLIPPAGE_BPS, mode: 'auto' as const }
        : { capBps: manual, mode: 'manual' as const },
    ),
    wallet: args.wallet,
  })
}
