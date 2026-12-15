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
  /** T-PD-24: Learn lessons opened on this device (lesson numbers). */
  learnRead: number[]
  /** T-PD-24: lesson 7's checklist, the ticked items (indexes). */
  learnChecklist: number[]
  /**
   * T-PD-30 (finding 7): coach consent, one id per signed-in wallet and disclosure version (`coach/coach.ts`
   * consentId). The device-wide flag of T-PD-28 is no longer read.
   */
  coachConsents: string[]
  /** T-PD-31: the first-run tour was finished or skipped on this device (the packet's flag `tour.v1.done`). */
  tourV1Done: boolean
}

const KEY = 'local-state-v1'
const DEFAULTS: LocalState = {
  assets: [...ASSETS],
  coachConsents: [],
  learnChecklist: [],
  learnRead: [],
  notifyQualifiedOnly: true,
  onboarded: false,
  onboardingV1Done: false,
  remindersOptIn: false,
  tourV1Done: false,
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
