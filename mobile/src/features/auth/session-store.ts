import { useSyncExternalStore } from 'react'

import { setAuthTokenSupplier, setUnauthorizedHandler } from '@/features/data/api'

import { secureKv } from './secure-kv'
import { createSessionStore, type StoredSession } from './session-core'

// The user's session token lives only in the platform secure store (see secure-kv.ts).
export const sessionStore = createSessionStore(secureKv)

setAuthTokenSupplier(() => sessionStore.token())
// A 401 on an authenticated call means the server no longer accepts THAT token: forget it, but only if it is still the
// session in use, so a late answer for an old token cannot end a newer sign-in.
setUnauthorizedHandler((token) => void sessionStore.clearIfToken(token).catch(() => undefined))

void sessionStore.hydrate()

export function useSession(): StoredSession | null {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.snapshot)
}

export function useSessionReady(): boolean {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.isHydrated)
}
