import * as SecureStore from 'expo-secure-store'

import type { SecureKv } from './session-core'

// Everything the app keeps that must not be readable by other apps lives here: the session token and the saved,
// unconfirmed paper order. expo-secure-store is Android Keystore backed. WHEN_UNLOCKED_THIS_DEVICE_ONLY keeps it out of
// device backups and off other devices.
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

export const secureKv: SecureKv = {
  get: (k) => SecureStore.getItemAsync(k, options),
  remove: (k) => SecureStore.deleteItemAsync(k, options),
  set: (k, v) => SecureStore.setItemAsync(k, v, options),
}
