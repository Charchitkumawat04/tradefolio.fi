// Wallet balances for the swap presets and the pre-quote balance gate. Read-only RPC calls; parsed defensively and
// returned as null (not zero) when a value cannot be read, so the screen never invents a balance.

import { address as toAddress } from '@solana/kit'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'

import type { Balances } from './review'
import { USDC_MINT } from './tokens'

const UINT = /^\d{1,30}$/

export function sumTokenAccountAmounts(value: unknown): bigint | null {
  if (!Array.isArray(value)) return null
  let total = 0n
  for (const entry of value) {
    const info = (entry as { account?: { data?: { parsed?: { info?: { tokenAmount?: { amount?: unknown } } } } } })
      ?.account?.data?.parsed?.info
    const amount = info?.tokenAmount?.amount
    if (typeof amount !== 'string' || !UINT.test(amount)) return null
    total += BigInt(amount)
  }
  return total
}

export async function fetchSwapBalances(rpc: SolanaClient['rpc'], owner: string): Promise<Balances> {
  const wallet = toAddress(owner)
  const [sol, usdc] = await Promise.allSettled([
    rpc.getBalance(wallet, { commitment: 'confirmed' }).send(),
    rpc
      .getTokenAccountsByOwner(
        wallet,
        { mint: toAddress(USDC_MINT) },
        { commitment: 'confirmed', encoding: 'jsonParsed' },
      )
      .send(),
  ])
  return {
    SOL: sol.status === 'fulfilled' && typeof sol.value.value === 'bigint' ? sol.value.value : null,
    USDC: usdc.status === 'fulfilled' ? sumTokenAccountAmounts(usdc.value.value) : null,
  }
}
