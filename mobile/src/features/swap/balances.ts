// Wallet balances for the swap presets and the pre-quote balance gate. Read-only RPC calls; parsed defensively and
// returned as null (not zero) when a value cannot be read, so the screen never invents a balance.

import { address as toAddress } from '@solana/kit'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'

import type { Balances } from './review'
import { USDC_MINT } from './tokens'
import { deriveAssociatedTokenAddress } from './verify'

const UINT = /^\d{1,30}$/

// The balance of the wallet's CANONICAL USDC account (the associated token account a swap debits, SW-02), not a sum
// over every USDC account the wallet owns. Absent from the list = the account does not exist = 0.
export function canonicalTokenAccountAmount(value: unknown, canonical: string): bigint | null {
  if (!Array.isArray(value)) return null
  for (const entry of value) {
    const e = entry as {
      pubkey?: unknown
      account?: { data?: { parsed?: { info?: { tokenAmount?: { amount?: unknown } } } } }
    }
    if (e?.pubkey !== canonical) continue
    const amount = e.account?.data?.parsed?.info?.tokenAmount?.amount
    return typeof amount === 'string' && UINT.test(amount) ? BigInt(amount) : null
  }
  return 0n
}

export async function fetchSwapBalances(rpc: SolanaClient['rpc'], owner: string): Promise<Balances> {
  const wallet = toAddress(owner)
  const [sol, usdc, ata] = await Promise.allSettled([
    rpc.getBalance(wallet, { commitment: 'confirmed' }).send(),
    rpc
      .getTokenAccountsByOwner(
        wallet,
        { mint: toAddress(USDC_MINT) },
        { commitment: 'confirmed', encoding: 'jsonParsed' },
      )
      .send(),
    deriveAssociatedTokenAddress(owner, USDC_MINT),
  ])
  return {
    SOL: sol.status === 'fulfilled' && typeof sol.value.value === 'bigint' ? sol.value.value : null,
    USDC:
      usdc.status === 'fulfilled' && ata.status === 'fulfilled'
        ? canonicalTokenAccountAmount(usdc.value.value, ata.value)
        : null,
  }
}
