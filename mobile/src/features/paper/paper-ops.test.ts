import { describe, expect, it, vi } from 'vitest'

import { createSessionStore, type SecureKv } from '@/features/auth/session-core'
import { ApiError } from '@/features/data/api'

import { createCooldown } from './cooldown'
import { captureSession, isCurrent, paperCall } from './paper-ops'

const A = 'A'.repeat(44)
const B = 'B'.repeat(44)
const NOW = 1_800_000_000

const kv = (): SecureKv => {
  const m = new Map<string, string>()
  return {
    get: async (k) => m.get(k) ?? null,
    remove: async (k) => void m.delete(k),
    set: async (k, v) => void m.set(k, v),
  }
}

async function signedIn(address: string, token: string) {
  const store = createSessionStore(kv(), () => NOW)
  store.observeWallet(address)
  await store.commitSignIn({ address, expires_ts: NOW + 1000, token }, store.generation())
  return store
}

async function switchTo(store: ReturnType<typeof createSessionStore>, address: string, token: string) {
  store.observeWallet(address) // drops the old wallet's session, as the session boundary does
  await store.commitSignIn({ address, expires_ts: NOW + 1000, token }, store.generation())
}

describe('A02: captureSession', () => {
  it('captures the wallet, the token and the generation of the session in force', async () => {
    const store = await signedIn(A, 'tok-A')
    expect(captureSession(store)).toEqual({ generation: store.generation(), token: 'tok-A', wallet: A })
  })

  it('refuses with no session, and with a connected wallet that is not the session wallet', async () => {
    const empty = createSessionStore(kv(), () => NOW)
    expect(() => captureSession(empty)).toThrowError(ApiError)
    const store = await signedIn(A, 'tok-A')
    store.observeWallet(B) // the session for A is dropped at once
    expect(() => captureSession(store)).toThrowError(ApiError)
  })
})

describe('A02: isCurrent', () => {
  it('is true only while the same session of the same wallet is in force', async () => {
    const store = await signedIn(A, 'tok-A')
    const s = captureSession(store)
    expect(isCurrent(store, s)).toBe(true)
    await switchTo(store, B, 'tok-B')
    expect(isCurrent(store, s)).toBe(false)
  })

  it('is false after sign-out, and after sign-out then sign-in again as the same wallet (a new session)', async () => {
    const store = await signedIn(A, 'tok-A')
    const s = captureSession(store)
    await store.clear()
    expect(isCurrent(store, s)).toBe(false)
    await store.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'tok-A2' }, store.generation())
    expect(isCurrent(store, s)).toBe(false)
  })

  it('is false when the connected wallet changed even before the old session was dropped', async () => {
    const store = await signedIn(A, 'tok-A')
    const s = captureSession(store)
    expect(store.connectedWallet()).toBe(A)
    store.observeWallet(B)
    expect(isCurrent(store, s)).toBe(false)
  })
})

describe('A02: paperCall passes the captured token and sends nothing for a stale session', () => {
  it('passes the token captured at the start, not whatever is current at dispatch', async () => {
    const store = await signedIn(A, 'tok-A')
    const cooldown = createCooldown()
    const s = captureSession(store)
    const call = vi.fn(async (token: string) => token)
    await expect(paperCall({ cooldown, store }, s, call)).resolves.toBe('tok-A')
    expect(call.mock.calls[0]![0]).toBe('tok-A')
  })

  it.each(['a different wallet signed in', 'the wallet signed out'])(
    '%s before dispatch: the call is never made',
    async (how) => {
      const store = await signedIn(A, 'tok-A')
      const cooldown = createCooldown()
      const s = captureSession(store)
      if (how.startsWith('a different')) await switchTo(store, B, 'tok-B')
      else await store.clear()
      const call = vi.fn(async (token: string) => token)
      await expect(paperCall({ cooldown, store }, s, call)).rejects.toMatchObject({ code: 'STALE_SESSION' })
      expect(call).not.toHaveBeenCalled()
    },
  )

  it('the guard handed to the call goes false the moment the session changes', async () => {
    const store = await signedIn(A, 'tok-A')
    const s = captureSession(store)
    let guard!: () => boolean
    await paperCall({ cooldown: createCooldown(), store }, s, async (_t, g) => {
      guard = g
    })
    expect(guard()).toBe(true)
    await switchTo(store, B, 'tok-B')
    expect(guard()).toBe(false)
  })

  it('a wait the server asked for is noted against the wallet that made the call, not the one now connected', async () => {
    const store = await signedIn(A, 'tok-A')
    const cooldown = createCooldown()
    const s = captureSession(store)
    const e = await paperCall({ cooldown, store }, s, async () => {
      await switchTo(store, B, 'tok-B') // wallet switches while the request is in flight
      throw new ApiError(429, 'RATE_LIMITED', 'x', 30)
    }).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ApiError)
    expect(cooldown.remainingSeconds(A)).toBeGreaterThan(0)
    expect(cooldown.remainingSeconds(B)).toBe(0)
  })

  it('a refusal that was never a server answer (stale session) starts no wait', async () => {
    const store = await signedIn(A, 'tok-A')
    const cooldown = createCooldown()
    const s = captureSession(store)
    await store.clear()
    await paperCall({ cooldown, store }, s, async () => 1).catch(() => undefined)
    expect(cooldown.remainingSeconds(A)).toBe(0)
  })

  it("writes are refused, unsent, during the wallet's wait; reads (checkCooldown off) are not", async () => {
    const store = await signedIn(A, 'tok-A')
    const cooldown = createCooldown()
    cooldown.note(A, new ApiError(429, 'RATE_LIMITED', 'x', 30))
    const s = captureSession(store)
    const write = vi.fn(async () => 'ok')
    await expect(paperCall({ cooldown, store }, s, write, { checkCooldown: true })).rejects.toMatchObject({
      code: 'COOLDOWN',
      status: 429,
    })
    expect(write).not.toHaveBeenCalled()
    await expect(paperCall({ cooldown, store }, s, write)).resolves.toBe('ok')
  })

  it("another wallet's wait does not block this wallet", async () => {
    const store = await signedIn(A, 'tok-A')
    const cooldown = createCooldown()
    cooldown.note(B, new ApiError(429, 'RATE_LIMITED', 'x', 30))
    const write = vi.fn(async () => 'ok')
    await expect(paperCall({ cooldown, store }, captureSession(store), write, { checkCooldown: true })).resolves.toBe(
      'ok',
    )
  })
})
