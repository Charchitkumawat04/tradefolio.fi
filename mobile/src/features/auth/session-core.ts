// Session holder with an injected key-value store. The production binding (session-store.ts) uses expo-secure-store,
// which is Android Keystore backed; the session token is never put in AsyncStorage, MMKV or any plain store.
// This file has no native imports so the logic is unit-testable.
//
// One session boundary (reviews A02/A03):
// - `generation` counts every change of who is signed in (sign-in, sign-out, expiry, wallet switch). A slow sign-in can
//   only commit if the generation it started under is still current and the connected wallet is still its address.
// - The connected wallet is observed here. A different address drops the old session at once, so the old bearer is
//   never supplied for another wallet; the caller gets the dropped session back to revoke it on the server.
// - The session expires on a timer and on `recheck()` (foreground), not only when someone happens to read it.
// - Cleanup requested by a request is bound to the token that made it (`clearIfToken`).
// - Secure-store writes run one at a time in the order the decisions were made.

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

/** The secure store could not save a new sign-in, so it does not count (review A03). */
export class SessionStorageError extends Error {
  constructor() {
    super('The sign-in could not be saved in secure storage on this device.')
    this.name = 'SessionStorageError'
  }
}

const KEY = 'tradefolio-session-v1'
const MAX_TIMER_MS = 2_000_000_000 // below the 2^31-1 ms setTimeout limit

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
  let generation = 0
  // Counts sign-in commits that reached the secure write; the latest decision owns what is on disk.
  let commitSeq = 0
  let wallet: string | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let queue: Promise<void> = Promise.resolve()
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  /** Runs storage work strictly in call order; a failed write does not block the ones after it. */
  function enqueue(op: () => Promise<void>): Promise<void> {
    const run = queue.then(op, op)
    queue = run.catch(() => undefined)
    return run
  }
  const persist = (s: StoredSession | null) => enqueue(() => (s ? kv.set(KEY, JSON.stringify(s)) : kv.remove(KEY)))

  function schedule() {
    if (timer) clearTimeout(timer)
    timer = null
    if (!current) return
    const ms = Math.min(MAX_TIMER_MS, Math.max(1, current.expires_ts - now()) * 1000)
    timer = setTimeout(() => {
      timer = null
      recheck()
      if (current) schedule() // not expired yet (capped timer, or the clock moved): look again
    }, ms)
  }

  /** The only place `current` changes. */
  function setCurrent(next: StoredSession | null) {
    if (next === null && current === null) return
    current = next
    generation += 1
    schedule()
    emit()
  }

  function recheck() {
    if (current && now() >= current.expires_ts) {
      // Expired locally: drop it. The server would refuse it anyway.
      setCurrent(null)
      void persist(null).catch(() => undefined)
    }
  }

  return {
    async clear() {
      generation += 1 // also when nothing was signed in: a sign-in whose write is still pending must not publish
      setCurrent(null)
      await persist(null)
    },
    /** Clears only if `token` is still the live one: a late 401 or a slow revoke must not end a newer session. */
    async clearIfToken(token: string): Promise<boolean> {
      if (current?.token !== token) return false
      await this.clear()
      return true
    },
    /**
     * The wallet the app reports as connected (null = none). Operations compare this with the session they started
     * under before they send anything.
     */
    connectedWallet: (): string | null => wallet,
    /**
     * A sign-in counts only once it is durable and still current (review A03): it is written to the secure store FIRST,
     * and only then does the bearer become visible. Returns false if nothing changed in storage terms but the sign-in
     * is no longer wanted (another sign-in, sign-out, wallet switch or expiry happened meanwhile); throws
     * `SessionStorageError` if the secure write failed. In both cases there is no session in memory from this call.
     */
    async commitSignIn(session: StoredSession, startedGeneration: number): Promise<boolean> {
      if (generation !== startedGeneration) return false
      if (wallet !== session.address) return false
      if (now() >= session.expires_ts) return false
      const next: StoredSession = { address: session.address, expires_ts: session.expires_ts, token: session.token }
      const mine = ++commitSeq
      try {
        await persist(next)
      } catch {
        // Put storage back in line with memory (best effort); a newer commit owns the disk, so leave it alone.
        if (commitSeq === mine) void persist(current).catch(() => undefined)
        throw new SessionStorageError()
      }
      if (commitSeq !== mine) return false // a newer sign-in decided after this one; its write is the later one
      if (generation !== startedGeneration || wallet !== next.address || now() >= next.expires_ts) {
        // Superseded during the write (sign-out, wallet switch, expiry): the disk must match memory again.
        void persist(current).catch(() => undefined)
        return false
      }
      setCurrent(next)
      return true
    },
    generation: () => generation,
    get(): StoredSession | null {
      recheck()
      return current
    },
    /** Reads the saved session once at start-up. A corrupt, expired or other-wallet value is discarded, never trusted. */
    async hydrate() {
      const startedGeneration = generation
      let raw: string | null = null
      try {
        raw = await kv.get(KEY)
      } catch {
        raw = null
      }
      if (generation === startedGeneration) {
        let parsed: unknown = null
        try {
          parsed = raw ? JSON.parse(raw) : null
        } catch {
          parsed = null
        }
        if (valid(parsed) && now() < parsed.expires_ts && (wallet === null || parsed.address === wallet)) {
          setCurrent(parsed)
        } else if (raw) {
          await persist(null).catch(() => undefined)
        }
      }
      hydrated = true
      emit()
    },
    isHydrated: () => hydrated,
    /**
     * Tell the store which wallet is connected (null = none). If a session exists for a different address it is dropped
     * immediately and returned so the caller can revoke it on the server and clear wallet-scoped data.
     */
    observeWallet(address: string | null): StoredSession | null {
      if (address !== wallet) {
        wallet = address
        generation += 1 // a sign-in that started for another wallet must not commit
      }
      if (address && current && current.address !== address) {
        const dropped = current
        setCurrent(null)
        void persist(null).catch(() => undefined)
        return dropped
      }
      return null
    },
    recheck,
    snapshot: () => current,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    token(): string | null {
      recheck()
      return current?.token ?? null
    },
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>
