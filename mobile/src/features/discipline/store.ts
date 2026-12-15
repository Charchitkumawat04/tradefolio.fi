import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import { type DiaryEntry, syncEntries } from './diary'
import { type PlanVersion, savePlanVersion, type TradingPlan } from './plan'

// The plan's versions and the diary, on this device only (T-PD-01 criterion 3). Nothing here is sent to the server.
// Its own storage, so "Clear local data" (preferences, challenge history, onboarding) does not erase a trader's diary.
const storage = createMMKV({ id: 'tradefolio-discipline' })

const PLAN_KEY = 'plan-versions-v1'
const DIARY_KEY = 'diary-v1'
const OFFERED_KEY = 'plan-offered-v1'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = storage.getString(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

interface State {
  versions: PlanVersion[]
  diary: DiaryEntry[]
  planOffered: boolean
}

let state: State = {
  diary: readJson<DiaryEntry[]>(DIARY_KEY, []),
  planOffered: storage.getBoolean(OFFERED_KEY) ?? false,
  versions: readJson<PlanVersion[]>(PLAN_KEY, []),
}
const listeners = new Set<() => void>()

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  if (patch.versions) storage.set(PLAN_KEY, JSON.stringify(patch.versions))
  if (patch.diary) storage.set(DIARY_KEY, JSON.stringify(patch.diary))
  if (patch.planOffered !== undefined) storage.set(OFFERED_KEY, patch.planOffered)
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
