import { describe, expect, it } from 'vitest'

import { createSessionStore, type SecureKv } from './session-core'

function memoryKv(initial?: string): SecureKv & { data: Map<string, string> } {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set('tradefolio-session-v1', initial)
  return {
    data,
    get: async (k) => data.get(k) ?? null,
    remove: async (k) => void data.delete(k),
    set: async (k, v) => void data.set(k, v),
  }
}

const session = { address: 'Addr1111111111111111111111111111111111111111', expires_ts: 2000, token: 'T'.repeat(43) }

describe('session store', () => {
  it('saves to the secure store and serves the token while it is live', async () => {
    const kv = memoryKv()
    const s = createSessionStore(kv, () => 1000)
    await s.save(session)
    expect(s.token()).toBe(session.token)
    expect(JSON.parse(kv.data.get('tradefolio-session-v1')!)).toEqual(session)
  })

  it('hydrates a saved live session', async () => {
    const s = createSessionStore(memoryKv(JSON.stringify(session)), () => 1000)
    expect(s.isHydrated()).toBe(false)
    await s.hydrate()
    expect(s.isHydrated()).toBe(true)
    expect(s.get()).toEqual(session)
  })

  it('discards an expired saved session on hydrate and removes it from storage', async () => {
    const kv = memoryKv(JSON.stringify(session))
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

  it('stops serving a token the moment it expires', async () => {
    let t = 1000
    const s = createSessionStore(memoryKv(), () => t)
    await s.save(session)
    expect(s.token()).toBe(session.token)
    t = 2000
    expect(s.token()).toBeNull()
    expect(s.snapshot()).toBeNull()
  })

  it('clear forgets the token and notifies listeners', async () => {
    const kv = memoryKv()
    const s = createSessionStore(kv, () => 1000)
    let n = 0
    s.subscribe(() => n++)
    await s.save(session)
    await s.clear()
    expect(s.token()).toBeNull()
    expect(kv.data.size).toBe(0)
    expect(n).toBe(2)
  })

  it('still forgets the token if the secure store fails to delete', async () => {
    const kv = memoryKv()
    kv.remove = async () => {
      throw new Error('keystore unavailable')
    }
    const s = createSessionStore(kv, () => 1000)
    await s.save(session)
    await expect(s.clear()).rejects.toThrow()
    expect(s.token()).toBeNull()
  })
})
