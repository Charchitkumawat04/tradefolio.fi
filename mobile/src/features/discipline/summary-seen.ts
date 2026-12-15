import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

// Which 20-trade summaries have been opened (T-PD-08 B8, QAS P2 history, UXR P2.9): per wallet, per journey, per
// block. A block is marked only when that block itself is opened. Its own storage, so the per-wallet store (T-PD-08 A1)
// is untouched; Profile's "Delete local data" clears it with the rest. A signed-out reader has its own "guest" scope.

const storage = createMMKV({ id: 'tradefolio-discipline-seen' })
const keyOf = (wallet: string | null) => `seen:${wallet ?? 'guest'}`

const listeners = new Set<() => void>()
const cache = new Map<string, readonly string[]>()
const EMPTY: readonly string[] = []

function read(wallet: string | null): readonly string[] {
  const k = keyOf(wallet)
  const hit = cache.get(k)
  if (hit) return hit
  let list: readonly string[] = EMPTY
  try {
    const raw = storage.getString(k)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    // Unreadable data only hides the "new" mark; every summary stays reachable.
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) list = parsed
  } catch {
    list = EMPTY
  }
  cache.set(k, list)
  return list
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** The block keys (`blockKey`) this wallet has opened. */
export function useSeenBlocks(wallet: string | null): readonly string[] {
  return useSyncExternalStore(subscribe, () => read(wallet))
}

export function markBlockSeen(wallet: string | null, key: string) {
  const list = read(wallet)
  if (list.includes(key)) return
  const next = [...list, key]
  storage.set(keyOf(wallet), JSON.stringify(next))
  cache.set(keyOf(wallet), next)
  listeners.forEach((l) => l())
}

/** Profile, "Delete local data". */
export function clearSeenBlocks() {
  storage.clearAll()
  cache.clear()
  listeners.forEach((l) => l())
}
