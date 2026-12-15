// T-PD-28 B: the diary coach chat. Copy, the request body and the answer states. Pure; the conversation is kept in
// memory only (the screen's state), never stored. Contract: docs/tasks/T-PD-27.md §B.

import { ApiError } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'

/** T-PD-31: the name shown everywhere (diary row, screen title, accessibility labels). Route names keep `coach`. */
export const COACH_TITLE = 'AI Coach'
// T-PD-30 (finding 7): say exactly what is sent (this chat's messages and the last 30 paper trades), nothing absent.
export const COACH_INTRO =
  'I read your paper trades. Before any feedback I ask a few exact questions. Which trade do you want to look at?'
export const CONSENT_TEXT =
  'Your messages in this chat and your last 30 paper trades are sent to Anthropic (Claude) to write the reply. Continue?'

/**
 * T-PD-30 (finding 7): consent belongs to one signed-in wallet and one wording of the sheet. A new wording, or another
 * wallet, asks again. Raise the version whenever CONSENT_TEXT changes what it discloses.
 */
// T-PD-36: v3, the provider changed to Anthropic (Claude): every wallet is asked again.
export const CONSENT_VERSION = 3
export const consentId = (wallet: string) => `${wallet}:v${CONSENT_VERSION}`
export const hasConsent = (given: readonly string[], wallet: string) => given.includes(consentId(wallet))
export const giveConsent = (given: readonly string[], wallet: string): string[] =>
  hasConsent(given, wallet) ? [...given] : [...given, consentId(wallet)].slice(-20)
export const dropConsent = (given: readonly string[], wallet: string): string[] =>
  given.filter((c) => c !== consentId(wallet))
export const CONSENT_YES = 'Continue'
export const CONSENT_NO = 'Not now'
export const NOT_CONFIGURED = 'The AI Coach is not switched on yet.'
export const LIMIT_TEXT = 'Daily limit reached. Try again tomorrow (UTC).'
export const NO_REPLY = 'No reply. Try again.'
export const UNDER_INPUT = 'Feedback on your own records. Not financial advice.'
export const CLEAR_CHAT = 'Clear chat'
export const SEND = 'Send'
export const RETRY = 'Try again'

/** The contract's limits: at most 20 messages, 2,000 characters each. */
export const MAX_MESSAGES = 20
export const MAX_CHARS = 2000

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  /** The first message, written by the app; never sent. */
  local?: boolean
  /** T-PD-32: the server's signature of this reply, sent back with it; the server refuses unsigned assistant turns. */
  replySig?: string
}

export const initialChat = (): ChatMessage[] => [{ content: COACH_INTRO, local: true, role: 'assistant' }]
export const addUser = (chat: ChatMessage[], text: string): ChatMessage[] => [...chat, { content: text.trim(), role: 'user' }]
export const addReply = (chat: ChatMessage[], text: string, replySig?: string): ChatMessage[] => [
  ...chat,
  { content: text, role: 'assistant', ...(replySig ? { replySig } : {}) },
]

/** T-PD-32: the server refused the history (an unsigned or altered assistant turn); the chat starts over. */
export const CHAT_RESET = 'Chat reset. Start again.'

export function canSend(text: string, busy: boolean): boolean {
  const t = text.trim()
  return !busy && t.length > 0 && t.length <= MAX_CHARS
}

export interface CoachRequest {
  messages: { role: 'user' | 'assistant'; content: string; reply_sig?: string }[]
  consent: true
}

/**
 * The last 20 messages that are not local (the fixed first message is never sent), starting with a user message. User
 * messages are cut to 2,000 characters. T-PD-32: an assistant turn goes back exactly as the server wrote it, with its
 * `reply_sig`; cutting it would break the signature.
 */
export function requestBody(chat: ChatMessage[]): CoachRequest {
  let msgs: CoachRequest['messages'] = chat
    .filter((m) => !m.local)
    .map((m) =>
      m.role === 'assistant'
        ? { content: m.content, role: m.role, ...(m.replySig ? { reply_sig: m.replySig } : {}) }
        : { content: m.content.slice(0, MAX_CHARS), role: m.role },
    )
  msgs = msgs.slice(-MAX_MESSAGES)
  while (msgs.length && msgs[0]!.role !== 'user') msgs = msgs.slice(1)
  return { consent: true, messages: msgs }
}

export type CoachFailure =
  | { kind: 'not_configured' | 'limit' | 'no_reply' | 'other'; text: string; retry: boolean }
  | { kind: 'reset'; text: string; retry: false }
  | { kind: 'locked' | 'consent'; text: string; retry: false }

/** What the screen shows for a failed send (T-PD-28 B.3). The server's own message is never shown. */
export function coachFailure(e: unknown): CoachFailure {
  if (e instanceof ApiError) {
    // T-PD-32: the history was refused; the screen clears the chat and says so.
    if (e.status === 400 && e.code === 'COACH_BAD_HISTORY') return { kind: 'reset', retry: false, text: CHAT_RESET }
    if (e.code === 'COACH_NOT_CONFIGURED') return { kind: 'not_configured', retry: false, text: NOT_CONFIGURED }
    if (e.status === 429) return { kind: 'limit', retry: false, text: LIMIT_TEXT }
    if (e.status === 504 || e.code === 'COACH_TIMEOUT' || e.code === 'NETWORK' || e.status === 0)
      return { kind: 'no_reply', retry: true, text: NO_REPLY }
    if (e.code === 'COACH_CONSENT_REQUIRED') return { kind: 'consent', retry: false, text: CONSENT_TEXT }
    // Plan access is the diary's gate: the existing paywall state.
    if ((e.status === 402 || e.status === 403) && e.code !== 'PAYMENTS_NOT_OPEN')
      return { kind: 'locked', retry: false, text: '' }
    return { kind: 'other', retry: e.status >= 500, text: plainApiError(e) }
  }
  return { kind: 'other', retry: true, text: plainApiError(e) }
}
