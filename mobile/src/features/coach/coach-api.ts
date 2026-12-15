import { ApiError, request } from '@/features/data/api'

import type { CoachRequest } from './coach'

// T-PD-27 §B: POST /v1/diary/coach, signed in, plan access required. The server times out at 25 s, so the app waits a
// little longer before it says "No reply".
export const COACH_TIMEOUT_MS = 30_000

type Send = (path: string, opts: Parameters<typeof request>[1]) => Promise<unknown>

export async function postCoach(token: string, body: CoachRequest, send: Send = request): Promise<string> {
  const r = await send('/v1/diary/coach', { auth: true, body, method: 'POST', timeoutMs: COACH_TIMEOUT_MS, token })
  const reply = (r as { reply?: unknown } | null)?.reply
  if (typeof reply !== 'string' || reply.trim() === '')
    throw new ApiError(200, 'BAD_RESPONSE', 'The server answered, but the answer could not be read.')
  return reply
}
