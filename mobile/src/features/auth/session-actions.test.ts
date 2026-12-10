import { describe, expect, it, vi } from 'vitest'

import { ApiError, type AuthChallenge } from '@/features/data/api'

import { createSessionStore, type SecureKv } from './session-core'
import { signInAndCommit, signOutSession } from './session-actions'
import { buildSignInMessage, SignInError } from './sign-in'

const A = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin'
const B = '7vXQmGjU5jYb8N3VQHdC7mQy1y9gHcM1Z2uFvL5r9ePk'
const NONCE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const NOW = 1_800_000_005

const kv = (): SecureKv => {
  const m = new Map<string, string>()
  return {
    get: async (k) => m.get(k) ?? null,
    remove: async (k) => void m.delete(k),
    set: async (k, v) => void m.set(k, v),
  }
}

function deps(address: string, over: Partial<Parameters<typeof signInAndCommit>[1]> = {}) {
  const issued = 1_800_000_000
  const challenge: AuthChallenge = {
    expires_ts: issued + 300,
    message: buildSignInMessage({ address, expires: issued + 300, issued, nonce: NONCE }),
    nonce: NONCE,
  }
  return {
    address,
    challenge: vi.fn(async () => challenge),
    now: () => NOW,
    signMessage: vi.fn(async (m: Uint8Array) => Uint8Array.from([...m, ...new Uint8Array(64).fill(7)])),
    verify: vi.fn(async (i: { address: string }) => ({
      address: i.address,
      expires_ts: NOW + 86_400,
      token: `tok-${i.address.slice(0, 4)}`,
    })),
    ...over,
  }
}

describe('signInAndCommit (A02)', () => {
  it('saves the session when the wallet is unchanged', async () => {
    const s = createSessionStore(kv(), () => NOW)
    s.observeWallet(A)
    const revoke = vi.fn(async () => undefined)
    const session = await signInAndCommit(s, deps(A), revoke)
    expect(s.token()).toBe(session.token)
    expect(revoke).not.toHaveBeenCalled()
  })

  it('does not save, and revokes the server session, when the wallet changed while the signature was pending', async () => {
    const s = createSessionStore(kv(), () => NOW)
    s.observeWallet(A)
    const revoke = vi.fn(async () => undefined)
    const d = deps(A, {
      signMessage: vi.fn(async (m: Uint8Array) => {
        s.observeWallet(B) // user switched wallets while the approval sheet was open
        return Uint8Array.from([...m, ...new Uint8Array(64).fill(7)])
      }),
    })
    const err = await signInAndCommit(s, d, revoke).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(SignInError)
    expect((err as SignInError).code).toBe('SUPERSEDED')
    expect(s.token()).toBeNull()
    expect(revoke).toHaveBeenCalledWith('tok-9xQe')
  })

  it('does not save over a sign-in that finished first', async () => {
    const s = createSessionStore(kv(), () => NOW)
    s.observeWallet(A)
    const revoke = vi.fn(async () => undefined)
    const slow = deps(A, {
      verify: vi.fn(async (i: { address: string }) => {
        await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'winner' }, s.generation())
        return { address: i.address, expires_ts: NOW + 86_400, token: 'loser' }
      }),
    })
    await expect(signInAndCommit(s, slow, revoke)).rejects.toBeInstanceOf(SignInError)
    expect(s.token()).toBe('winner')
  })
})

describe('signInAndCommit (A03): durable before reported', () => {
  it('a failed secure write is reported as a failed sign-in, the session is not kept, and the server session is revoked', async () => {
    const store = kv()
    store.set = async () => {
      throw new Error('keystore full')
    }
    const s = createSessionStore(store, () => NOW)
    s.observeWallet(A)
    const revoke = vi.fn(async () => undefined)
    const err = await signInAndCommit(s, deps(A), revoke).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(SignInError)
    expect((err as SignInError).code).toBe('STORAGE')
    expect((err as SignInError).message).toMatch(/not signed in/i)
    expect(s.token()).toBeNull()
    expect(revoke).toHaveBeenCalledWith('tok-9xQe')
  })

  it('a sign-out during the write is reported as superseded and revoked', async () => {
    const store = kv()
    const realSet = store.set
    let s!: ReturnType<typeof createSessionStore>
    store.set = async (k, v) => {
      void s.clear() // the user signs out while the write is in flight (its own delete queues behind this write)
      await realSet(k, v)
    }
    s = createSessionStore(store, () => NOW)
    s.observeWallet(A)
    const revoke = vi.fn(async () => undefined)
    const err = await signInAndCommit(s, deps(A), revoke).catch((e: unknown) => e)
    expect((err as SignInError).code).toBe('SUPERSEDED')
    expect(s.token()).toBeNull()
    expect(revoke).toHaveBeenCalledTimes(1)
  })
})

describe('signOutSession (A03)', () => {
  it('says so when the secure store could not delete the session, even if the server revoked it', async () => {
    const store = kv()
    const s = createSessionStore(store, () => NOW)
    s.observeWallet(A)
    await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'one' }, s.generation())
    store.remove = async () => {
      throw new Error('keystore unavailable')
    }
    const revoke = vi.fn(async () => undefined)
    await expect(signOutSession(s, revoke)).resolves.toEqual({ cleared: false, revoked: true })
    expect(s.token()).toBeNull() // gone from memory regardless
    expect(revoke).toHaveBeenCalledWith('one') // and still revoked on the server
  })

  it('reports both failures together', async () => {
    const store = kv()
    const s = createSessionStore(store, () => NOW)
    s.observeWallet(A)
    await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'one' }, s.generation())
    store.remove = async () => {
      throw new Error('keystore unavailable')
    }
    await expect(
      signOutSession(
        s,
        vi.fn(async () => Promise.reject(new ApiError(0, 'NETWORK', 'x'))),
      ),
    ).resolves.toEqual({ cleared: false, revoked: false })
  })

  it('turns the session off locally first, then revokes the captured token', async () => {
    const s = createSessionStore(kv(), () => NOW)
    s.observeWallet(A)
    await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'one' }, s.generation())
    let tokenWhileRevoking: string | null = 'unset'
    const revoke = vi.fn(async () => {
      tokenWhileRevoking = s.token()
    })
    await expect(signOutSession(s, revoke)).resolves.toEqual({ cleared: true, revoked: true })
    expect(revoke).toHaveBeenCalledWith('one')
    expect(tokenWhileRevoking).toBeNull() // already off on this device while the server call ran
  })

  it('does not end a newer sign-in that happened while the revoke was in flight', async () => {
    const s = createSessionStore(kv(), () => NOW)
    s.observeWallet(A)
    await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'one' }, s.generation())
    const revoke = vi.fn(async () => {
      await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'two' }, s.generation())
    })
    await signOutSession(s, revoke)
    expect(s.token()).toBe('two')
  })

  it('reports local-only when the server could not confirm the revoke', async () => {
    const s = createSessionStore(kv(), () => NOW)
    s.observeWallet(A)
    await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'one' }, s.generation())
    const offline = vi.fn(async () => Promise.reject(new ApiError(0, 'NETWORK', 'x')))
    await expect(signOutSession(s, offline)).resolves.toEqual({ cleared: true, revoked: false })
    expect(s.token()).toBeNull()
  })

  it('counts a 401 as revoked (the server had already ended it) and no session as nothing to do', async () => {
    const s = createSessionStore(kv(), () => NOW)
    s.observeWallet(A)
    await s.commitSignIn({ address: A, expires_ts: NOW + 1000, token: 'one' }, s.generation())
    await expect(
      signOutSession(
        s,
        vi.fn(async () => Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'x'))),
      ),
    ).resolves.toEqual({ cleared: true, revoked: true })
    const none = vi.fn()
    await expect(signOutSession(s, none)).resolves.toEqual({ cleared: true, revoked: true })
    expect(none).not.toHaveBeenCalled()
  })
})
