// Plain-language text for API failures. The server's own `message` is shown only for codes whose text we have
// reviewed here; anything else gets a neutral sentence, so a server or proxy cannot put arbitrary text in front of the
// user as if it were app copy (AGENTS.md rule 8: responses are data).

import { ApiError } from './api'

// A Map, not an object: the code comes from the server, and an object lookup would also find inherited names such as
// "constructor" or "__proto__" and hand a non-string to the screen (review A09).
const BY_CODE = new Map<string, string>(
  Object.entries({
    BAD_REQUEST: 'The request was not valid. Nothing was changed.',
    CAPITAL_FIXED: 'Your paper capital is fixed. To start over, use the kill switch in Profile.',
    CAPITAL_NOT_COMMITTED: 'Choose your paper capital once before your first paper order. Nothing was ordered.',
    BAD_RESPONSE: 'The server answered, but the answer could not be read.',
    STORAGE: 'The order could not be saved safely on this device, so it was not sent.',
    CONFIG: 'This build of the app has no trusted tradefolio.fi server address, so it did not send anything.',
    CONFLICT: 'That changed at the same moment somewhere else. Nothing was lost; try again.',
    DATA_STALE: 'Market data is behind right now, so new paper orders are paused until it catches up.',
    EXPERIMENT_UNAVAILABLE: 'Only the tested presets are available.',
    INSUFFICIENT_CASH: 'Not enough virtual cash for this order. Try a smaller amount.',
    INVALID_AMOUNT: 'Enter an amount of at least 1 virtual dollar.',
    INVALID_IDEMPOTENCY_KEY: 'The order could not be sent safely. Try again.',
    INVALID_MARKET: 'That market is not available.',
    INVALID_LEVERAGE: 'Leverage must be a whole number from 1× to 125×. Nothing was ordered.',
    INVALID_SETUP_ID: 'That rule is not available.',
    INVALID_SIDE: 'Choose long or short. Nothing was ordered.',
    INVALID_SL_TP: 'The stop and target do not make sense for this direction. Nothing was ordered.',
    MESSAGE_MISMATCH: 'The signed message did not match the sign-in request. Try signing in again.',
    NONCE_EXPIRED: 'The sign-in request expired. Try signing in again.',
    NONCE_UNKNOWN: 'The sign-in request was not recognised. Try signing in again.',
    NONCE_USED: 'That sign-in request was already used. Try signing in again.',
    POSITION_ALREADY_OPEN: 'You already have a paper position or order open. Close it first.',
    STOP_BEYOND_LIQUIDATION: 'The stop is at or past the liquidation price. Move it closer to the entry. Nothing was ordered.',
    STOP_REQUIRED: 'A stop is required above 1×. Nothing was ordered.',
    SIGNATURE_INVALID: 'The wallet signature could not be verified. Try signing in again.',
    UNAUTHORIZED: 'Your sign-in has ended. Sign in with your wallet again.',
    UNSUPPORTED_LEVERAGE: 'The server accepts 1× paper trades only for now. Nothing was ordered.',
  }),
)

function waitText(seconds: number | null) {
  if (seconds === null) return 'a little while'
  if (seconds < 90) return `${Math.max(1, seconds)} seconds`
  return `${Math.ceil(seconds / 60)} minutes`
}

export function plainApiError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.'
  if (error.code === 'STALE_SESSION') {
    return 'Your wallet or sign-in changed, so nothing was sent. Check which wallet is connected and try again.'
  }
  // A receipt miss from the by-key lookup (T-A5-11). It is not an answer about whether the order was placed.
  if (error.code === 'ORDER_NOT_FOUND') return 'No order found yet. Check again in a moment.'
  if (error.code === 'NETWORK' || error.status === 0) {
    return 'Could not reach the tradefolio.fi server. Check your connection and try again.'
  }
  if (error.status === 429) return `Too many requests. Try again in ${waitText(error.retryAfterSeconds)}.`
  if (error.status === 503) {
    return error.retryAfterSeconds === null
      ? 'tradefolio.fi is temporarily unavailable. Try again shortly.'
      : `tradefolio.fi is temporarily unavailable. Try again in ${waitText(error.retryAfterSeconds)}.`
  }
  const known = BY_CODE.get(error.code)
  if (known) return known
  if (error.status === 401) return BY_CODE.get('UNAUTHORIZED')!
  if (error.status >= 500) return 'The tradefolio.fi server had a problem. Try again shortly.'
  return 'That did not work. Try again.'
}

/** True for failures worth an automatic "Retry" button (network, rate limit, server trouble). */
export function isRetryable(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 429 || error.status >= 500 || error.code === 'CONFLICT')
  )
}
