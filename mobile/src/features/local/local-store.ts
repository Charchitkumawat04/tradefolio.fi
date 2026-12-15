import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

// Guest state kept on this device only. Nothing here is synced; "Clear local data" in Profile wipes it.
const storage = createMMKV({ id: 'tradefolio-local' })

export type AssetId = 'SOL' | 'BTC' | 'ETH'
export const ASSETS: AssetId[] = ['SOL', 'BTC', 'ETH']

export interface LocalState {
  onboarded: boolean
  /** T-PD-19: the mascot onboarding (the eight paradoxes) was finished or skipped on this device. */
  onboardingV1Done: boolean
  assets: AssetId[]
  remindersOptIn: boolean
  notifyQualifiedOnly: boolean
  seenChallenges: string[]
}

const KEY = 'local-state-v1'
const DEFAULTS: LocalState = {
  assets: [...ASSETS],
  notifyQualifiedOnly: true,
  onboarded: false,
  onboardingV1Done: false,
  remindersOptIn: false,
  seenChallenges: [],
}

function read(): LocalState {
  try {
    const raw = storage.getString(KEY)
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<LocalState>) } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

let current = read()
const listeners = new Set<() => void>()

export function getLocal() {
  return current
}

export function setLocal(patch: Partial<LocalState>) {
  current = { ...current, ...patch }
  storage.set(KEY, JSON.stringify(current))
  listeners.forEach((l) => l())
}

export function clearLocal() {
  storage.clearAll()
  current = DEFAULTS
  listeners.forEach((l) => l())
}

export function useLocal(): LocalState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}
