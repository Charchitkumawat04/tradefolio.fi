// The one paper order per wallet whose outcome is not known yet, kept in secure storage so it survives leaving the screen
// and restarting the app (review A04). The server returns the ORIGINAL order for a reused Idempotency-Key, so the only
// safe way to find out is to replay the SAME serialized body with the SAME key. This record is that pair.
// No native imports: storage is injected, so this is unit-tested.

import type { SecureKv } from '@/features/auth/session-core'

export interface PendingOrder {
  v: 1
  wallet: string
  /** What the order was for, for display only (market and rule). */
  intent: string
  /** The serialized OrderRequest exactly as first sent. */
  body: string
  key: string
  created_ts: number
}

const PREFIX = 'tradefolio-paper-pending-v1-'
// SecureStore keys may contain only letters, digits, ".", "-" and "_": a base58 address is safe, anything else is not.
const SAFE_WALLET = /^[A-Za-z0-9]{32,44}$/

function valid(x: unknown, wallet: string): x is PendingOrder {
  if (typeof x !== 'object' || x === null) return false
  const p = x as Record<string, unknown>
  return (
    p.v === 1 &&
    p.wallet === wallet &&
    typeof p.intent === 'string' &&
    typeof p.body === 'string' &&
    p.body.length > 0 &&
    typeof p.key === 'string' &&
    /^[A-Za-z0-9_-]{8,64}$/.test(p.key) &&
    typeof p.created_ts === 'number'
  )
}

export function createPendingStore(kv: SecureKv) {
  const cache = new Map<string, PendingOrder | null>()
  const listeners = new Set<() => void>()
  let queue: Promise<void> = Promise.resolve()
  const emit = () => listeners.forEach((l) => l())

  function enqueue<T>(op: () => Promise<T>): Promise<T> {
    const run = queue.then(op, op)
    queue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }
  function keyOf(wallet: string): string {
    if (!SAFE_WALLET.test(wallet)) throw new Error('bad wallet address')
    return PREFIX + wallet
  }

  return {
    /** Forgets the saved order after the server has given a definite answer. */
    clear(wallet: string): Promise<void> {
      cache.set(wallet, null)
      emit()
      return enqueue(() => kv.remove(keyOf(wallet)))
    },
    /** Reads this wallet's saved order from storage (also on first use after a restart). */
    load(wallet: string): Promise<PendingOrder | null> {
      return enqueue(async () => {
        if (cache.has(wallet)) return cache.get(wallet) ?? null
        let found: PendingOrder | null = null
        try {
          const raw = await kv.get(keyOf(wallet))
          const parsed: unknown = raw ? JSON.parse(raw) : null
          found = valid(parsed, wallet) ? parsed : null
        } catch {
          found = null
        }
        cache.set(wallet, found)
        emit()
        return found
      })
    },
    /** `undefined` until loaded. */
    peek: (wallet: string): PendingOrder | null | undefined => cache.get(wallet),
    /** Persists BEFORE the request is sent. Throws if it could not be saved, and then nothing may be sent. */
    save(order: PendingOrder): Promise<void> {
      return enqueue(async () => {
        await kv.set(keyOf(order.wallet), JSON.stringify(order))
        cache.set(order.wallet, order)
        emit()
      })
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}

export type PendingStore = ReturnType<typeof createPendingStore>
