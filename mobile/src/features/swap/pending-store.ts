// Device persistence for the pending swap (SW-04): its own MMKV instance, so "Clear local data" in Profile (which wipes
// the guest store) cannot erase a swap that may still land. Only the signature, blockhash, wallet address, token pair
// and amounts are stored; no transaction bytes.

import { createMMKV } from 'react-native-mmkv'

import { createKeyValuePendingStore } from './pending'

const storage = createMMKV({ id: 'tradefolio-swap' })

export const devicePendingStore = createKeyValuePendingStore({
  getString: (k) => storage.getString(k),
  remove: (k) => void storage.remove(k),
  set: (k, v) => storage.set(k, v),
})
