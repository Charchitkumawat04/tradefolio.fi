import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSessionStore, SessionStorageError, type SecureKv, type StoredSession } from './session-core'

const KEY = 'tradefolio-session-v1'

function memoryKv(initial?: string) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(KEY, initial)
  const log: string[] = []
  const kv: SecureKv & { data: Map<string, string>; log: string[]; delay: number } = {
    data,
    delay: 0,
    get: async (k) => data.get(k) ?? null,
    log,
    remove: async (k) => {
      if (kv.delay) await new Promise((r) => setTimeout(r, kv.delay))
      log.push('remove')
      data.delete(k)
    },
    set: async (k, v) => {
      // The first write is slower than the second, to expose any unserialized ordering.
      if (kv.delay) await new Promise((r) => setTimeout(r, kv.delay))
      log.push(`set:${JSON.parse(v).address}`)
      data.set(k, v)
    },
  }
  return kv
}

const A = 'AddrA111111111111111111111111111111111111111'
const B = 'AddrB111111111111111111111111111111111111111'
const sess = (address = A, expires_ts = 2000, token = `T-${address}`): StoredSession => ({ address, expires_ts, token })

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('session store: basics', () => {
  it('commits to the secure store and serves the token while it is live', async () => {
    const kv = memoryKv()
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    expect(await s.commitSignIn(sess(), s.generation())).toBe(true)
    expect(s.token()).toBe('T-' + A)
    expect(JSON.parse(kv.data.get(KEY)!)).toEqual(sess())
  })

  it('hydrates a saved live session', async () => {
    const s = createSessionStore(memoryKv(JSON.stringify(sess())), () => 1000)
    expect(s.isHydrated()).toBe(false)
    await s.hydrate()
    expect(s.isHydrated()).toBe(true)
    expect(s.get()).toEqual(sess())
  })

  it('discards an expired saved session on hydrate and removes it from storage', async () => {
    const kv = memoryKv(JSON.stringify(sess()))
    const s = createSessionStore(kv, () => 2000)
    await s.hydrate()
    expect(s.token()).toBeNull()
    expect(kv.data.size).toBe(0)
  })

  it('discards corrupt or wrongly shaped data instead of trusting it', async () => {
    for (const raw of ['not json', '{"token":5}', 'null', '{"token":"","address":"a","expires_ts":9999}']) {
      const s = createSessionStore(memoryKv(raw), () => 1000)
      await s.hydrate()
      expect(s.token()).toBeNull()
    }
  })

  it('clear forgets the token and notifies listeners', async () => {
    const kv = memoryKv()
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    await s.commitSignIn(sess(), s.generation())
    let n = 0
    s.subscribe(() => n++)
    await s.clear()
    expect(s.token()).toBeNull()
    expect(kv.data.size).toBe(0)
    expect(n).toBeGreaterThan(0)
  })

  it('still forgets the token if the secure store fails to delete', async () => {
    const kv = memoryKv()
    kv.remove = async () => {
      throw new Error('keystore unavailable')
    }
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    await s.commitSignIn(sess(), s.generation())
    await expect(s.clear()).rejects.toThrow()
    expect(s.token()).toBeNull()
  })
})

describe('A03: expiry', () => {
  it('signs the UI out when the session expires while the app sits idle', async () => {
    let t = 1000
    const s = createSessionStore(memoryKv(), () => t)
    s.observeWallet(A)
    await s.commitSignIn(sess(A, 1100), s.generation())
    let seen: StoredSession | null = s.snapshot()
    s.subscribe(() => (seen = s.snapshot()))
    expect(seen).not.toBeNull()
    t = 1100
    vi.advanceTimersByTime(100_000)
    expect(seen).toBeNull()
    expect(s.snapshot()).toBeNull()
    expect(s.token()).toBeNull()
  })

  it('rechecks on demand (app returns to the foreground after the timer was suspended)', async () => {
    let t = 1000
    const kv = memoryKv()
    const s = createSessionStore(kv, () => t)
    s.observeWallet(A)
    await s.commitSignIn(sess(A, 1100), s.generation())
    t = 5000 // the OS froze timers while backgrounded
    expect(s.snapshot()).not.toBeNull()
    s.recheck()
    expect(s.snapshot()).toBeNull()
    await vi.runAllTimersAsync()
    expect(kv.data.size).toBe(0)
  })

  it('does not leave a timer behind after sign-out', async () => {
    const s = createSessionStore(memoryKv(), () => 1000)
    s.observeWallet(A)
    await s.commitSignIn(sess(A, 1100), s.generation())
    await s.clear()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('A03: cleanup is bound to the token that asked for it', () => {
  it('a late 401 for an old token does not clear a newer session', async () => {
    const s = createSessionStore(memoryKv(), () => 1000)
    s.observeWallet(A)
    await s.commitSignIn(sess(A, 2000, 'old'), s.generation())
    await s.commitSignIn(sess(A, 2000, 'new'), s.generation())
    expect(await s.clearIfToken('old')).toBe(false)
    expect(s.token()).toBe('new')
    expect(await s.clearIfToken('new')).toBe(true)
    expect(s.token()).toBeNull()
  })

  it('local sign-out drops the captured session only', async () => {
    const s = createSessionStore(memoryKv(), () => 1000)
    s.observeWallet(A)
    await s.commitSignIn(sess(A, 2000, 'first'), s.generation())
    const captured = s.get()!
    await s.commitSignIn(sess(A, 2000, 'second'), s.generation()) // signed in again while revoke was pending
    expect(await s.clearIfToken(captured.token)).toBe(false)
    expect(s.token()).toBe('second')
  })
})

describe('A03: writes are serialized', () => {
  it('the last decision wins in storage even when an earlier write is slower', async () => {
    const kv = memoryKv()
    kv.delay = 50
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    const first = s.commitSignIn(sess(A, 2000, 'one'), s.generation())
    const second = s.commitSignIn(sess(A, 2000, 'two'), s.generation())
    await vi.advanceTimersByTimeAsync(500)
    await Promise.all([first, second])
    expect(JSON.parse(kv.data.get(KEY)!).token).toBe('two')
    expect(s.token()).toBe('two')
    const cleared = s.clear()
    await vi.advanceTimersByTimeAsync(500)
    await cleared
    expect(kv.data.size).toBe(0)
    expect(kv.log.at(-1)).toBe('remove')
  })
})

describe('A03: a sign-in counts only after the secure write succeeded and is still current', () => {
  it('serves no token while the write is still pending, and serves it once it has finished', async () => {
    const kv = memoryKv()
    kv.delay = 50
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    const commit = s.commitSignIn(sess(), s.generation())
    await vi.advanceTimersByTimeAsync(10)
    expect(s.token()).toBeNull()
    expect(s.snapshot()).toBeNull()
    await vi.advanceTimersByTimeAsync(100)
    expect(await commit).toBe(true)
    expect(s.token()).toBe('T-' + A)
  })

  it('a failed secure write is a failed sign-in: no session in memory, nothing left on disk', async () => {
    const kv = memoryKv()
    kv.set = async () => {
      throw new Error('keystore full')
    }
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    await expect(s.commitSignIn(sess(), s.generation())).rejects.toBeInstanceOf(SessionStorageError)
    expect(s.token()).toBeNull()
    expect(s.snapshot()).toBeNull()
    expect(kv.data.size).toBe(0)
  })

  it('a wallet switch during the write drops the sign-in and leaves storage matching memory (empty)', async () => {
    const kv = memoryKv()
    kv.delay = 50
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    const commit = s.commitSignIn(sess(), s.generation())
    await vi.advanceTimersByTimeAsync(10)
    s.observeWallet(B)
    await vi.advanceTimersByTimeAsync(500)
    expect(await commit).toBe(false)
    expect(s.token()).toBeNull()
    expect(kv.data.size).toBe(0)
  })

  it('a sign-out during the write drops the sign-in', async () => {
    const kv = memoryKv()
    kv.delay = 50
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    const commit = s.commitSignIn(sess(), s.generation())
    await vi.advanceTimersByTimeAsync(10)
    const out = s.clear()
    await vi.advanceTimersByTimeAsync(500)
    expect(await commit).toBe(false)
    await out
    expect(s.token()).toBeNull()
    expect(kv.data.size).toBe(0)
  })

  it('a newer sign-in that started during the write wins, in memory and on disk', async () => {
    const kv = memoryKv()
    kv.delay = 50
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    const first = s.commitSignIn(sess(A, 2000, 'one'), s.generation())
    const second = s.commitSignIn(sess(A, 2000, 'two'), s.generation())
    await vi.advanceTimersByTimeAsync(500)
    expect(await first).toBe(false)
    expect(await second).toBe(true)
    expect(s.token()).toBe('two')
    expect(JSON.parse(kv.data.get(KEY)!).token).toBe('two')
  })

  it('a session that expires while it is being written is not published', async () => {
    let t = 1000
    const kv = memoryKv()
    kv.delay = 50
    const s = createSessionStore(kv, () => t)
    s.observeWallet(A)
    const commit = s.commitSignIn(sess(A, 1010), s.generation())
    t = 1020
    await vi.advanceTimersByTimeAsync(100)
    expect(await commit).toBe(false)
    expect(s.token()).toBeNull()
    expect(kv.data.size).toBe(0)
  })
})

describe('A02: one session boundary', () => {
  it('drops the old session at once when a different wallet connects, and hands back its token to revoke', async () => {
    const kv = memoryKv()
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    await s.commitSignIn(sess(A), s.generation())
    const dropped = s.observeWallet(B)
    expect(dropped?.token).toBe('T-' + A)
    expect(s.token()).toBeNull() // synchronously: no bearer for A while B is connected
    expect(s.snapshot()).toBeNull()
    await vi.runAllTimersAsync()
    expect(kv.data.size).toBe(0)
  })

  it('keeps the session when the same wallet is observed again, or when no wallet is connected', async () => {
    const s = createSessionStore(memoryKv(), () => 1000)
    s.observeWallet(A)
    await s.commitSignIn(sess(A), s.generation())
    expect(s.observeWallet(A)).toBeNull()
    expect(s.observeWallet(null)).toBeNull()
    expect(s.token()).toBe('T-' + A)
  })

  it('catches a saved session that belongs to another wallet right after start-up', async () => {
    const s = createSessionStore(memoryKv(JSON.stringify(sess(A))), () => 1000)
    s.observeWallet(B) // the wallet reported before the saved session finished loading
    await s.hydrate()
    expect(s.token()).toBeNull()
  })

  it('refuses to commit a sign-in that finished after the wallet changed', async () => {
    const kv = memoryKv()
    const s = createSessionStore(kv, () => 1000)
    s.observeWallet(A)
    const started = s.generation()
    s.observeWallet(B) // user switched wallet while A's signature was pending
    expect(await s.commitSignIn(sess(A), started)).toBe(false)
    expect(s.token()).toBeNull()
    expect(kv.data.size).toBe(0)
  })

  it('refuses to commit a sign-in for A while B is the connected wallet', async () => {
    const s = createSessionStore(memoryKv(), () => 1000)
    s.observeWallet(B)
    expect(await s.commitSignIn(sess(A), s.generation())).toBe(false)
  })

  it('refuses to commit when the generation moved on (sign-out or a newer sign-in during the wait)', async () => {
    const s = createSessionStore(memoryKv(), () => 1000)
    s.observeWallet(A)
    const started = s.generation()
    await s.commitSignIn(sess(A, 2000, 'newer'), s.generation())
    expect(await s.commitSignIn(sess(A, 2000, 'stale'), started)).toBe(false)
    expect(s.token()).toBe('newer')
  })

  it('refuses to commit an already expired session', async () => {
    const s = createSessionStore(memoryKv(), () => 3000)
    s.observeWallet(A)
    expect(await s.commitSignIn(sess(A, 2000), s.generation())).toBe(false)
  })
})
