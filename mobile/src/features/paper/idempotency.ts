// Idempotency-Key handling for paper orders. The server returns the ORIGINAL order for a reused key and does not
// compare request bodies, so a key may only ever be reused for a byte-identical request, and only when the previous
// attempt's outcome is unknown (network failure, 5xx, lost concurrent write). Success or a definite refusal ends it.

import { ApiError } from '@/features/data/api'

import { newIdempotencyKey } from './paper-format'

export function outcomeUnknown(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500 || error.code === 'CONFLICT')
}

export function createKeyKeeper(generate: () => string = newIdempotencyKey) {
  let pending: { key: string; body: string } | null = null
  return {
    /** The key to send for this request body. */
    keyFor(body: string): string {
      if (!pending || pending.body !== body) pending = { body, key: generate() }
      return pending.key
    },
    onError(error: unknown) {
      if (!outcomeUnknown(error)) pending = null
    },
    onSuccess() {
      pending = null
    },
  }
}
