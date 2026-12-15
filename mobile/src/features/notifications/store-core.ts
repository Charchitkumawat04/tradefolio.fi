// T-PD-26: the persisted notification list, one per wallet (or the guest), on this phone only. The storage is injected,
// so the store runs in unit tests; `store.ts` gives it MMKV.

import {
  type AppNotice,
  markAllRead,
  markRead,
  mergeNotices,
  type NoticeEvent,
  parseNotices,
  unreadCount,
} from './events'

export interface NoticeKv {
  getString(key: string): string | undefined
  set(key: string, value: string): void
}

const keyOf = (wallet: string | null) => `notices-v1:${wallet ?? 'guest'}`
const EMPTY: readonly AppNotice[] = []

export function createNoticeStore(kv: NoticeKv) {
  let wallet: string | null = null
  let list: readonly AppNotice[] = EMPTY
  let loaded = false
  const listeners = new Set<() => void>()

  function emit() {
    listeners.forEach((l) => l())
  }

  function load(w: string | null) {
    if (loaded && w === wallet) return
    wallet = w
    loaded = true
    list = parseNotices(kv.getString(keyOf(w))) ?? EMPTY
    emit()
  }

  function save(next: AppNotice[]) {
    list = next
    try {
      kv.set(keyOf(wallet), JSON.stringify(next))
    } catch {
      // kept for this session; the next sync writes again
    }
    emit()
  }

  return {
    /** Adds the events the fetched state shows for `w`. The first sync of a wallet stores its history as read. */
    sync(w: string | null, events: readonly NoticeEvent[]) {
      load(w)
      const first = kv.getString(keyOf(w)) === undefined
      const next = mergeNotices(list, events, first)
      const same = next.length === list.length && next.every((n, i) => n === list[i])
      if (!same || first) save(next)
    },
    open(w: string | null) {
      load(w)
    },
    list: () => list,
    unread: () => unreadCount(list),
    markAllRead() {
      if (unreadCount(list) > 0) save(markAllRead(list))
    },
    markRead(id: string) {
      if (list.some((n) => n.id === id && !n.read)) save(markRead(list, id))
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
  }
}

export type NoticeStore = ReturnType<typeof createNoticeStore>
