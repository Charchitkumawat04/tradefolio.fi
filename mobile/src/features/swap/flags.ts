// Swap kill switch (T-A5-05 step 1, T-A6-03 verdict FAIL for release). In-app swap is OFF unless the build sets
// EXPO_PUBLIC_SWAP_ENABLED to exactly the string "true". Anything else (unset, "1", "TRUE", " true") is OFF.
//
// Expo inlines `process.env.EXPO_PUBLIC_*` at build time, so the literal member access below must stay as written
// (no destructuring, no computed key). It is read on every call so tests can stub it; in an app build it is a constant.
//
// When OFF, every side-effecting entry point refuses before doing anything: Jupiter `getOrder` and `execute` throw
// before any fetch, the controller never calls the wallet's `signTransactions`, and the runtime's wallet bridge
// rejects. The screen and every "Swap" entry show SWAP_DISABLED_NOTICE instead.

import { SWAP_ERROR_MESSAGE, SwapError } from './errors'

export const SWAP_DISABLED_NOTICE = SWAP_ERROR_MESSAGE.SWAP_DISABLED

export function isSwapEnabled(): boolean {
  return process.env.EXPO_PUBLIC_SWAP_ENABLED === 'true'
}

export function assertSwapEnabled(where: string): void {
  if (!isSwapEnabled()) throw new SwapError('SWAP_DISABLED', where)
}
