// The one paper order per wallet whose outcome is not known yet, kept in secure storage so it survives leaving the screen
// and restarting the app (review A04). The record holds the order's Idempotency-Key (and the exact body that was sent).
// Since T-A5-10 the follow-up is a read-only GET /v1/paper/orders/by-key/{key}; the body is never POSTed a second time.
//
// Rules (A04):
// - A storage read that FAILS is not "no record": load() throws, nothing is cached, and the flow refuses to send anything
//   until storage can be read again. Only a read that succeeds and finds nothing means "none".
// - A record that is corrupt, for another wallet, or older than the server's receipt retention (180 days) is removed.
// - A record is cleared only if its key is still the one the caller resolved (`clearIf`).
// No native imports: storage and the clock are injected, so this is unit-tested.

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

/** The server keeps idempotency receipts for at least 180 days; a saved intent older than that can no longer be checked. */
export const PENDING_MAX_AGE_S = 180 * 86_400

/** True once a saved order is past the server's receipt retention. Checked on every read, warm cache included. */
export function isExpired(order: PendingOrder, nowSec: number): boolean {
  return nowSec - order.created_ts > PENDING_MAX_AGE_S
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
    typeof p.created_ts === 'number' &&
    Number.isFinite(p.created_ts)
  )
}

/** Secure storage could not be read or written. Nothing may be sent on the strength of a record that could not be read. */
export class PendingStorageError extends Error {
  constructor(public readonly op: 'read' | 'write') {
    super(
      op === 'read' ? 'The saved order could not be read from this device.' : 'The order could not be saved safely.',
    )
    this.name = 'PendingStorageError'
  }
}

export function createPendingStore(kv: SecureKv, nowSec: () => number = () => Math.floor(Date.now() / 1000)) {
  const cache = new Map<string, PendingOrder | null>()
  const failedReads = new Set<string>()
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

  /** Reads (or recalls) this wallet's record. Runs inside the queue. Throws PendingStorageError on a failed read. */
  async function read(wallet: string): Promise<PendingOrder | null> {
    if (cache.has(wallet)) {
      const warm = cache.get(wallet) ?? null
      if (!warm || !isExpired(warm, nowSec())) return warm
      // Expired while warm (T-A5-10): drop it exactly as a cold read would, so it can neither be looked up nor block.
      cache.set(wallet, null)
      await kv.remove(keyOf(wallet)).catch(() => undefined)
      emit()
      return null
    }
    let raw: string | null
    try {
      raw = await kv.get(keyOf(wallet))
    } catch {
      if (!failedReads.has(wallet)) {
        failedReads.add(wallet)
        emit()
      }
      throw new PendingStorageError('read')
    }
    let found: PendingOrder | null = null
    let drop = false
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (valid(parsed, wallet) && !isExpired(parsed, nowSec())) found = parsed
        else drop = true // corrupt, someone else's, or too old to be checked on the server any more
      } catch {
        drop = true
      }
    }
    if (drop) await kv.remove(keyOf(wallet)).catch(() => undefined)
    failedReads.delete(wallet)
    cache.set(wallet, found)
    emit()
    return found
  }

  return {
    /** Forgets the saved order only if it is still the one with `key` (a different, newer record is left alone). */
    clearIf(wallet: string, key: string): Promise<boolean> {
      return enqueue(async () => {
        const current = await read(wallet)
        if (!current || current.key !== key) return false
        await kv.remove(keyOf(wallet))
        cache.set(wallet, null)
        emit()
        return true
      })
    },
    /** Reads this wallet's saved order from storage. Throws PendingStorageError if storage cannot be read. */
    load(wallet: string): Promise<PendingOrder | null> {
      return enqueue(() => read(wallet))
    },
    /** `undefined` until loaded. An expired record reads as null here too (the next load removes it from storage). */
    peek: (wallet: string): PendingOrder | null | undefined => {
      const held = cache.get(wallet)
      return held && isExpired(held, nowSec()) ? null : held
    },
    /** True after a read failed and until one succeeds. New orders are paused meanwhile. */
    readFailed: (wallet: string): boolean => failedReads.has(wallet),
    /** Persists BEFORE the request is sent. Throws PendingStorageError if it could not be saved: nothing may be sent. */
    save(order: PendingOrder): Promise<void> {
      return enqueue(async () => {
        try {
          await kv.set(keyOf(order.wallet), JSON.stringify(order))
        } catch {
          throw new PendingStorageError('write')
        }
        cache.set(order.wallet, order)
        failedReads.delete(order.wallet)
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
