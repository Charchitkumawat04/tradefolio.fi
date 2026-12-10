// Classifies a failed paper-order request: did the server definitely NOT place it, or might it have? The server returns
// the ORIGINAL order for a reused Idempotency-Key and does not compare bodies, so a saved (body, key) pair is only ever
// replayed unchanged, and only while the outcome is unknown (see pending-order.ts).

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
