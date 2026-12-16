import { ApiError, request } from '@/features/data/api'

import { type CoachDiagram, type CoachRequest, parseDiagram } from './coach'

// T-PD-27 §B: POST /v1/diary/coach, signed in, plan access required. The server times out at 25 s, so the app waits a
// little longer before it says "No reply".
export const COACH_TIMEOUT_MS = 30_000

type Send = (path: string, opts: Parameters<typeof request>[1]) => Promise<unknown>

/** T-PD-32: the reply and the server's signature of it (`reply_sig`), kept to send back with that assistant turn. */
export interface CoachReply {
  reply: string
  replySig: string | undefined
  /** T-PD-42: the trade chart sent with the reply, when well formed. */
  diagram: CoachDiagram | undefined
}

export async function postCoach(token: string, body: CoachRequest, send: Send = request): Promise<CoachReply> {
  const r = await send('/v1/diary/coach', { auth: true, body, method: 'POST', timeoutMs: COACH_TIMEOUT_MS, token })
  const o = (r ?? {}) as { reply?: unknown; reply_sig?: unknown; diagram?: unknown }
  if (typeof o.reply !== 'string' || o.reply.trim() === '')
    throw new ApiError(200, 'BAD_RESPONSE', 'The server answered, but the answer could not be read.')
  const sig = typeof o.reply_sig === 'string' && o.reply_sig !== '' && o.reply_sig.length <= 512 ? o.reply_sig : undefined
  return { diagram: parseDiagram(o.diagram) ?? undefined, reply: o.reply, replySig: sig }
}
