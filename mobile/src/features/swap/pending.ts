// Pending swaps (T-A5-05, SW-04). Once the wallet has returned a valid signature and the app is about to submit, the
// transaction may land whatever /execute later says. Its identity (the locally derived signature and the message's
// blockhash) is persisted BEFORE submission and kept until mainnet says what happened:
//   - signature confirmed/finalized without error → landed;
//   - signature confirmed/finalized with an error → failed on-chain (network fee charged, swap amount not moved);
//   - no status AND the blockhash has expired (checked, then the status re-read) → it can no longer land;
//   - anything else, including RPC errors → still pending.
// While a swap is pending no new swap can start, and nothing is ever resubmitted automatically. Pure; no React imports.

import type { ChainReader } from './chain'
import type { TokenSymbol } from './tokens'

export interface PendingSwap {
  signature: string
  wallet: string
  recentBlockhash: string
  createdAtMs: number
  input: TokenSymbol
  output: TokenSymbol
  inAmount: string // base units, decimal string
  minOutAmount: string // base units, decimal string
  executeHint: string | null // Jupiter's code / text for the attempt, data only
}

export interface PendingStore {
  load(): PendingSwap | null
  save(pending: PendingSwap): void
  clear(): void
}

export type Reconciliation = 'landed' | 'failed' | 'not-landed' | 'pending'

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,90}$/
const UINT = /^\d{1,30}$/

export function parsePending(raw: string | null | undefined): PendingSwap | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Record<string, unknown>
    const sym = (s: unknown): s is TokenSymbol => s === 'SOL' || s === 'USDC'
    if (
      typeof v.signature === 'string' &&
      B58.test(v.signature) &&
      typeof v.wallet === 'string' &&
      B58.test(v.wallet) &&
      typeof v.recentBlockhash === 'string' &&
      B58.test(v.recentBlockhash) &&
      typeof v.createdAtMs === 'number' &&
      sym(v.input) &&
      sym(v.output) &&
      typeof v.inAmount === 'string' &&
      UINT.test(v.inAmount) &&
      typeof v.minOutAmount === 'string' &&
      UINT.test(v.minOutAmount)
    ) {
      return {
        createdAtMs: v.createdAtMs,
        executeHint: typeof v.executeHint === 'string' ? v.executeHint.slice(0, 120) : null,
        inAmount: v.inAmount,
        input: v.input,
        minOutAmount: v.minOutAmount,
        output: v.output,
        recentBlockhash: v.recentBlockhash,
        signature: v.signature,
        wallet: v.wallet,
      }
    }
  } catch {
    // fall through
  }
  // A record we cannot read is kept as "unknown" by the caller (see createKeyValuePendingStore).
  return null
}

// A store over any string key-value backend (MMKV on the device, a Map in tests). An unreadable record is NOT silently
// dropped: `load` reports a corrupt marker so the UI keeps the user from starting a new swap until they check.
export function createKeyValuePendingStore(kv: {
  getString(key: string): string | undefined
  set(key: string, value: string): void
  remove(key: string): void
}): PendingStore & { isCorrupt(): boolean } {
  const KEY = 'swap-pending-v1'
  return {
    clear: () => kv.remove(KEY),
    isCorrupt: () => {
      const raw = kv.getString(KEY)
      return raw !== undefined && parsePending(raw) === null
    },
    load: () => parsePending(kv.getString(KEY)),
    save: (p) => kv.set(KEY, JSON.stringify(p)),
  }
}

export function memoryPendingStore(): PendingStore & { isCorrupt(): boolean; raw: () => string | undefined } {
  const map = new Map<string, string>()
  const store = createKeyValuePendingStore({
    getString: (k) => map.get(k),
    remove: (k) => void map.delete(k),
    set: (k, v) => void map.set(k, v),
  })
  return { ...store, raw: () => map.get('swap-pending-v1') }
}

function settled(status: Awaited<ReturnType<ChainReader['getSignatureStatus']>>): Reconciliation | null {
  if (!status) return null
  if (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized')
    return status.err === null ? 'landed' : 'failed'
  return 'pending' // seen but only processed: could still be dropped with its fork
}

export async function reconcilePending(pending: PendingSwap, chain: ChainReader): Promise<Reconciliation> {
  try {
    const first = settled(await chain.getSignatureStatus(pending.signature))
    if (first) return first
    if (await chain.isBlockhashValid(pending.recentBlockhash)) return 'pending'
    // The blockhash has expired, so no new block can include it. Re-read: it may have landed just before expiry.
    return settled(await chain.getSignatureStatus(pending.signature)) ?? 'not-landed'
  } catch {
    return 'pending'
  }
}
