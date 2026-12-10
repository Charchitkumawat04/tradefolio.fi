import { AppState } from 'react-native'

/**
 * Resolves when the app is active again, or after `maxMs` at the latest (the caller's own retry covers the rest).
 * Used after a wallet round trip: the wallet app is still in front for a moment when its answer arrives.
 */
export function waitForForeground(maxMs = 5_000): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      sub.remove()
      resolve()
    }
    const timer = setTimeout(done, maxMs)
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') done()
    })
  })
}
