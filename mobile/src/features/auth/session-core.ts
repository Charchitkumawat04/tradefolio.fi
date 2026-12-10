// Session holder with an injected key-value store. The production binding (session-store.ts) uses expo-secure-store,
// which is Android Keystore backed; the session token is never put in AsyncStorage, MMKV or any plain store.
// This file has no native imports so the logic is unit-testable.

export interface StoredSession {
  token: string
  address: string
  expires_ts: number
}

export interface SecureKv {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

const KEY = 'tradefolio-session-v1'

function valid(x: unknown): x is StoredSession {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  return (
    typeof s.token === 'string' &&
    s.token.length > 0 &&
    typeof s.address === 'string' &&
    s.address.length > 0 &&
    typeof s.expires_ts === 'number' &&
    Number.isFinite(s.expires_ts)
  )
}

export function createSessionStore(kv: SecureKv, now: () => number = () => Math.floor(Date.now() / 1000)) {
  let current: StoredSession | null = null
  let hydrated = false
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  function live(): StoredSession | null {
    if (current && now() >= current.expires_ts) {
      // Expired locally: drop it. The server would refuse it anyway.
      current = null
      void kv.remove(KEY).catch(() => undefined)
      emit()
    }
    return current
  }

  return {
    async clear() {
      current = null
      try {
        await kv.remove(KEY)
      } finally {
        emit()
      }
    },
    get(): StoredSession | null {
      return live()
    },
    isHydrated: () => hydrated,
    /** Reads the saved session once at start-up. A corrupt or expired value is discarded, never trusted. */
    async hydrate() {
      try {
        const raw = await kv.get(KEY)
        const parsed: unknown = raw ? JSON.parse(raw) : null
        current = valid(parsed) && now() < parsed.expires_ts ? parsed : null
        if (raw && !current) await kv.remove(KEY).catch(() => undefined)
      } catch {
        current = null
      }
      hydrated = true
      emit()
    },
    async save(session: StoredSession) {
      current = { address: session.address, expires_ts: session.expires_ts, token: session.token }
      await kv.set(KEY, JSON.stringify(current))
      emit()
    },
    snapshot: () => current,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    token(): string | null {
      return live()?.token ?? null
    },
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>
