// T-PD-31 §2: which callout of the tour is showing, if any. In memory; the only thing kept on the device is the flag
// that the tour was finished or skipped (`tourV1Done`, the packet's `tour.v1.done`).
import { useSyncExternalStore } from 'react'

import { setLocal } from '@/features/local/local-store'

import { nextStep } from './tour'

let step: number | null = null
const listeners = new Set<() => void>()

function set(next: number | null) {
  if (next === step) return
  step = next
  listeners.forEach((l) => l())
}

/** After the introduction, and from Profile, "App tour". Always from the first callout. */
export function startTour() {
  set(0)
}

/** "Next" and "Done". After the last callout the tour is over and the flag is set. */
export function advanceTour() {
  if (step === null) return
  const next = nextStep(step)
  if (next === null) setLocal({ tourV1Done: true })
  set(next)
}

/** "Skip tour" and the back button. */
export function endTour() {
  setLocal({ tourV1Done: true })
  set(null)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** The callout showing (0 to 4), or null when the tour is not running. */
export function useTourStep(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => step,
    () => null,
  )
}
