import * as SecureStore from 'expo-secure-store'
import { useSyncExternalStore } from 'react'

import { setAuthTokenSupplier, setUnauthorizedHandler } from '@/features/data/api'

import { createSessionStore, type StoredSession } from './session-core'

// The user's session token lives only in the platform secure store (Android Keystore through expo-secure-store).
// WHEN_UNLOCKED_THIS_DEVICE_ONLY keeps it out of device backups and off other devices.
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

export const sessionStore = createSessionStore({
  get: (k) => SecureStore.getItemAsync(k, options),
  remove: (k) => SecureStore.deleteItemAsync(k, options),
  set: (k, v) => SecureStore.setItemAsync(k, v, options),
})

setAuthTokenSupplier(() => sessionStore.token())
// A 401 on an authenticated call means the server no longer accepts the token: forget it so the UI asks to sign in again.
setUnauthorizedHandler(() => void sessionStore.clear().catch(() => undefined))

void sessionStore.hydrate()

export function useSession(): StoredSession | null {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.snapshot)
}

export function useSessionReady(): boolean {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.isHydrated)
}
