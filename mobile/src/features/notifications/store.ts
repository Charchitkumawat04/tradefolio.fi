// T-PD-26: the app's notification list in its own MMKV instance, and the hooks that read it. No React Native UI here, so
// `ui/primitives.tsx` can show the bell's unread dot without an import cycle.

import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import type { AppNotice } from './events'
import { createNoticeStore } from './store-core'

const storage = createMMKV({ id: 'tradefolio-notices' })

export const noticeStore = createNoticeStore({
  getString: (k) => storage.getString(k),
  set: (k, v) => storage.set(k, v),
})

export function useNotices(): readonly AppNotice[] {
  return useSyncExternalStore(noticeStore.subscribe, noticeStore.list, noticeStore.list)
}

export function useUnreadNotices(): number {
  return useSyncExternalStore(noticeStore.subscribe, noticeStore.unread, noticeStore.unread)
}
