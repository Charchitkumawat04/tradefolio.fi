// A wait the server asked for (429, or 503 with Retry-After), kept per wallet so paper writes stay off until it ends
// instead of just being displayed (review A07). Pure: the clock is injected.

import { ApiError } from '@/features/data/api'

/** A 429 that carries no Retry-After still means "wait"; this is the wait the app imposes then. */
export const DEFAULT_429_WAIT_S = 60

export function createCooldown(nowMs: () => number = () => Date.now()) {
  const until = new Map<string, number>()
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  function remainingSeconds(wallet: string): number {
    const end = until.get(wallet)
    if (end === undefined) return 0
    const ms = end - nowMs()
    if (ms <= 0) {
      until.delete(wallet)
      return 0
    }
    return Math.ceil(ms / 1000)
  }

  return {
    /** Records a wait if `error` asks for one. Returns the seconds now in force (0 if none). */
    note(wallet: string, error: unknown): number {
      if (!(error instanceof ApiError)) return remainingSeconds(wallet)
      let seconds = 0
      if (error.status === 429) seconds = error.retryAfterSeconds ?? DEFAULT_429_WAIT_S
      else if (error.status === 503 && error.retryAfterSeconds !== null) seconds = error.retryAfterSeconds
      if (seconds > 0) {
        // never shorten a wait that is already running
        until.set(wallet, Math.max(until.get(wallet) ?? 0, nowMs() + seconds * 1000))
        emit()
      }
      return remainingSeconds(wallet)
    },
    remainingSeconds,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}

export type Cooldown = ReturnType<typeof createCooldown>
