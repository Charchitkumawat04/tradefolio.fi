// Classifies a failed FIRST-attempt paper-order POST: did the server definitely NOT place it, or might it have? While the
// outcome is unknown the saved record is kept and only looked up by its key (read-only; see order-flow.ts), never re-POSTed.

import { ApiError } from '@/features/data/api'

/**
 * True when the order may exist on the server: the connection failed or timed out (NETWORK), the server failed (5xx),
 * lost a concurrent write (CONFLICT), or answered with something unreadable (BAD_RESPONSE). Any other answer, a plain
 * 4xx refusal, a 401, or something the app refused before sending, means it was not placed.
 */
export function outcomeUnknown(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'NETWORK' || error.status >= 500 || error.code === 'CONFLICT' || error.code === 'BAD_RESPONSE')
  )
}
