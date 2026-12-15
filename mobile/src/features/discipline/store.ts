import { useSyncExternalStore } from 'react'
import { createMMKV, type MMKV } from 'react-native-mmkv'

import { secureKv } from '@/features/auth/secure-kv'
import { sessionStore } from '@/features/auth/session-store'

import { type DayWindow, dayWindow, EMPTY_LEDGER } from './daily-count'
import type { DiaryEntry } from './diary'
import type { PlanVersion, TradingPlan } from './plan'
import { createDisciplineCore, type DisciplineCore, type DisciplineState, type Kv, StoreRefused } from './store-core'

// The plan's versions and the diary, on this device only (T-PD-01 criterion 3), one scope per verified wallet and one
// for a signed-out reader (T-PD-08 A1). Nothing here is sent to the server. The data is encrypted (AES-256) with a key
// kept in the platform secure store (Android Keystore backed, this device only). Profile's "Clear local data" clears
// every scope (PLAN_DIARY.md (b).8).

export type StoreStatus = 'loading' | 'ready' | 'unreadable'
/** loading: the key, the session or the storage is not read yet. ready / unreadable: see store-core.ts (A2). */
export type State = Omit<DisciplineState, 'status'> & { status: StoreStatus }

const KEY_NAME = 'discipline-store-key-v1'
const STORE_ID = 'tradefolio-discipline-v2'
/** The phone-wide, unencrypted store of before T-PD-08; moved into the first signed-in wallet, then emptied. */
const LEGACY_ID = 'tradefolio-discipline'

const mmkvKv = (m: MMKV): Kv => ({
  clearAll: () => m.clearAll(),
  getAllKeys: () => m.getAllKeys(),
  getString: (k) => m.getString(k),
  remove: (k) => void m.remove(k),
  set: (k, v) => m.set(k, v),
})

function randomKey(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
}

let core: DisciplineCore | null = null
let bootFailed = false
let snapshot: State = {
  day: null,
  diary: [],
  ledger: EMPTY_LEDGER,
  planOffered: false,
  readFailed: false,
  status: 'loading',
  summariesSeen: 0,
  unreadable: [],
  versions: [],
  wallet: null,
}
const listeners = new Set<() => void>()

function publish() {
  if (bootFailed) {
    snapshot = { ...snapshot, diary: [], readFailed: true, status: 'unreadable', unreadable: ['plan', 'diary'], versions: [] }
  } else if (core && sessionStore.isHydrated()) {
    snapshot = core.state()
  } else {
    snapshot = { ...snapshot, diary: [], readFailed: false, status: 'loading', unreadable: [], versions: [] }
  }
  listeners.forEach((l) => l())
}

/** Opens the scope of the session's wallet (or the guest's) whenever the session changes. */
function follow() {
  if (!core || !sessionStore.isHydrated()) return publish()
  const wallet = sessionStore.snapshot()?.address ?? null
  if (core.state().wallet !== wallet || snapshot.status === 'loading') core.open(wallet)
  else publish()
}

async function boot() {
  try {
    let key = await secureKv.get(KEY_NAME)
    if (!key) {
      const fresh = randomKey()
      await secureKv.set(KEY_NAME, fresh)
      key = await secureKv.get(KEY_NAME)
      if (key !== fresh) throw new Error('the store key was not kept')
    }
    const kv = mmkvKv(createMMKV({ encryptionKey: key, encryptionType: 'AES-256', id: STORE_ID }))
    const legacy = mmkvKv(createMMKV({ id: LEGACY_ID }))
    core = createDisciplineCore(kv, legacy)
    bootFailed = false
    core.subscribe(publish)
    sessionStore.subscribe(follow)
    follow()
  } catch {
    // Without the key the data cannot be read: shown as unreadable (never as empty) until a retry works.
    bootFailed = true
    publish()
  }
}
void boot()

function subscribe(l: () => void) {
  listeners.add(l)
  return () => void listeners.delete(l)
}

function ready(): DisciplineCore {
  if (!core || snapshot.status !== 'ready') throw new StoreRefused('The plan and diary cannot be changed right now.')
  return core
}

export function useDiscipline(): State {
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function getDiscipline(): State {
  return snapshot
}

/** Reads the storage again: after a failed start (the key) or an unreadable plan or diary. */
export function retryDiscipline() {
  if (!core) void boot()
  else follow()
}

/** The user's choice on the recovery screen: deletes only the parts of this wallet's data that cannot be read. */
export function deleteUnreadableDiscipline() {
  if (core && snapshot.status === 'unreadable') core.deleteUnreadable()
}

/** The plan in force, or null when none is saved. */
export function currentPlan(s: State = snapshot): PlanVersion | null {
  return s.versions.at(-1) ?? null
}

/** The entry with this id if it belongs to the wallet signed in now; otherwise null (T-PD-08 A1). */
export function findEntry(id: string): DiaryEntry | null {
  return core && snapshot.status === 'ready' ? core.findEntry(id) : null
}

export function savePlan(plan: TradingPlan, nowSec: number): PlanVersion {
  return ready().savePlan(plan, nowSec)
}

/** A flag, not data: while the store is not ready it is simply not recorded. */
export function markPlanOffered() {
  if (core && snapshot.status === 'ready') core.markPlanOffered()
}

export function addEntry(e: DiaryEntry) {
  ready().addEntry(e)
}

export function removeEntry(id: string) {
  ready().removeEntry(id)
}

export function updateEntry(id: string, patch: Partial<DiaryEntry>) {
  ready().updateEntry(id, patch)
}

export function syncDiary(...a: Parameters<DisciplineCore['syncDiary']>) {
  if (core && snapshot.status === 'ready') core.syncDiary(...a)
}

/** T-PD-08 A6: a receipt looked up by its exact idempotency key settles the entry holding that key, and no other. */
export function reconcileReceipt(key: string, order: Parameters<DisciplineCore['syncDiary']>[0][number]) {
  if (core && snapshot.status === 'ready') core.syncDiary([], { key, order })
}

/** A server list of this wallet's orders, fetched at `fetchedSec` (T-PD-08 A4). */
export function recordOrders(...a: Parameters<DisciplineCore['recordOrders']>) {
  if (core && snapshot.status === 'ready') core.recordOrders(...a)
}

/** Today's fixed window (A4); persisted when a new day starts. Without a ready store, computed only. */
export function rollDay(nowSec: number, tz: number): DayWindow {
  if (core && snapshot.status === 'ready') return core.rollDay(nowSec, tz)
  return dayWindow(snapshot.day, nowSec, tz)
}

export function newEntryId(): string {
  return `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function markSummarySeen(count: number) {
  if (core && snapshot.status === 'ready') core.markSummarySeen(count)
}

/** Profile, "Clear local data": the plan, its versions and the diary of every wallet on this phone go too. */
export function clearDiscipline() {
  if (core) core.clearAll()
  else createMMKV({ id: LEGACY_ID }).clearAll()
  publish()
}

export { StoreRefused }
