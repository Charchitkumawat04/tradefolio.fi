import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import { type DiaryEntry, syncEntries } from './diary'
import { type PlanVersion, savePlanVersion, type TradingPlan } from './plan'

// The plan's versions and the diary, on this device only (T-PD-01 criterion 3). Nothing here is sent to the server.
// Its own storage; Profile's "Clear local data" also clears it (PLAN_DIARY.md (b).8).
const storage = createMMKV({ id: 'tradefolio-discipline' })

const PLAN_KEY = 'plan-versions-v1'
const DIARY_KEY = 'diary-v1'
const OFFERED_KEY = 'plan-offered-v1'
const SEEN_KEY = 'summaries-seen-v1'

interface State {
  versions: PlanVersion[]
  diary: DiaryEntry[]
  planOffered: boolean
  /** How many 20-trade summaries the user has opened (the next one shows as a panel until opened). */
  summariesSeen: number
  /** The diary could not be read from storage. */
  readFailed: boolean
}

function load(): State {
  let readFailed = false
  const safe = <T>(key: string, fallback: T): T => {
    try {
      const raw = storage.getString(key)
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      readFailed = true
      return fallback
    }
  }
  return {
    diary: safe<DiaryEntry[]>(DIARY_KEY, []),
    planOffered: storage.getBoolean(OFFERED_KEY) ?? false,
    readFailed,
    summariesSeen: storage.getNumber(SEEN_KEY) ?? 0,
    versions: safe<PlanVersion[]>(PLAN_KEY, []),
  }
}

let state: State = load()
const listeners = new Set<() => void>()

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  if (patch.versions) storage.set(PLAN_KEY, JSON.stringify(patch.versions))
  if (patch.diary) storage.set(DIARY_KEY, JSON.stringify(patch.diary))
  if (patch.planOffered !== undefined) storage.set(OFFERED_KEY, patch.planOffered)
  if (patch.summariesSeen !== undefined) storage.set(SEEN_KEY, patch.summariesSeen)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export function useDiscipline(): State {
  return useSyncExternalStore(subscribe, () => state)
}

export function getDiscipline(): State {
  return state
}

/** The plan in force, or null when none is saved. */
export function currentPlan(s: State = state): PlanVersion | null {
  return s.versions.at(-1) ?? null
}

export function savePlan(plan: TradingPlan, nowSec: number): PlanVersion {
  const versions = savePlanVersion(state.versions, plan, nowSec)
  set({ versions })
  return versions.at(-1)!
}

export function markPlanOffered() {
  if (!state.planOffered) set({ planOffered: true })
}

export function addEntry(e: DiaryEntry) {
  set({ diary: [...state.diary, e] })
}

export function removeEntry(id: string) {
  set({ diary: state.diary.filter((e) => e.id !== id) })
}

export function updateEntry(id: string, patch: Partial<DiaryEntry>) {
  set({ diary: state.diary.map((e) => (e.id === id ? { ...e, ...patch } : e)) })
}

export function syncDiary(orders: Parameters<typeof syncEntries>[1], found?: Parameters<typeof syncEntries>[2]) {
  const diary = syncEntries(state.diary, orders, found)
  if (diary !== state.diary) set({ diary })
}

export function newEntryId(): string {
  return `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function markSummarySeen(count: number) {
  if (count > state.summariesSeen) set({ summariesSeen: count })
}

/** Profile, "Clear local data": the plan, its versions and the diary go too. */
export function clearDiscipline() {
  storage.clearAll()
  state = { diary: [], planOffered: false, readFailed: false, summariesSeen: 0, versions: [] }
  listeners.forEach((l) => l())
}
