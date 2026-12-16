// T-PD-28 B: the diary coach chat. Copy, the request body and the answer states. Pure; the conversation is kept in
// memory only (the screen's state), never stored. Contract: docs/tasks/T-PD-27.md §B.

import { ApiError, type Candle } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { usd } from '@/features/data/format'

/** T-PD-31: the name shown everywhere (diary row, screen title, accessibility labels). Route names keep `coach`. */
export const COACH_TITLE = 'AI Coach'
// T-PD-30 (finding 7): say exactly what is sent (this chat's messages and the last 30 paper trades), nothing absent.
export const COACH_INTRO =
  'I read your paper trades. Before any feedback I ask a few exact questions. Which trade do you want to look at?'
export const CONSENT_TEXT =
  'Your messages in this chat and your last 30 paper trades are sent to OpenAI to write the reply. Continue?'

/**
 * T-PD-30 (finding 7): consent belongs to one signed-in wallet and one wording of the sheet. A new wording, or another
 * wallet, asks again. Raise the version whenever CONSENT_TEXT changes what it discloses.
 */
export const CONSENT_VERSION = 2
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
  /** T-PD-42: the trade chart the server sent with this reply. Kept here, shown under the reply, never sent back. */
  diagram?: CoachDiagram
}

export const initialChat = (): ChatMessage[] => [{ content: COACH_INTRO, local: true, role: 'assistant' }]
export const addUser = (chat: ChatMessage[], text: string): ChatMessage[] => [...chat, { content: text.trim(), role: 'user' }]
export const addReply = (chat: ChatMessage[], text: string, replySig?: string, diagram?: CoachDiagram): ChatMessage[] => [
  ...chat,
  { content: text, role: 'assistant', ...(replySig ? { replySig } : {}), ...(diagram ? { diagram } : {}) },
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

// ---- T-PD-42: how to use the coach ---------------------------------------------------------------------------------

export const HOW_TO_USE = 'How to use'
export const HOW_TO_TITLE = 'How to get the most from AI Coach'
export const HOW_TO_BODY = [
  'AI Coach judges your decisions, not your results. A trade that made money can still be a poor decision, and a loss can be a good one.',
  'It reviews each trade against what the chart showed when you placed it: the candle, your entry, stop, target and size.',
  'Ask about one trade at a time and answer its questions honestly. The feedback is only as good as your answers.',
] as const
export const HOW_TO_CHIPS_LABEL = 'Try one of these'
export const STARTER_PROMPTS = [
  'Review my last trade: was the decision sound, whatever the result?',
  'Did I stick to my stop and target on my last three trades?',
  'What mistake do I repeat most, and what has it cost me?',
] as const

/** The card shows while the chat holds no message from the user: the first visit, and after "Clear chat". */
export const showHowTo = (chat: readonly ChatMessage[]): boolean => !chat.some((m) => m.role === 'user')

/** A chip puts its prompt in the message field; it never sends. */
export const starterDraft = (i: number): string => STARTER_PROMPTS[i] ?? ''

// ---- T-PD-42: the trade chart under a reply ------------------------------------------------------------------------

export interface CoachDiagram {
  label: string
  market: string
  side: 'long' | 'short'
  leverage: number
  status: string
  placed_ts: number | null
  entry_ts: number
  exit_ts: number | null
  exit_reason: string | null
  levels: {
    entry: number
    stop: number | null
    target: number | null
    exit: number | null
    liquidation: number | null
    last_close: number | null
  }
  candles: Candle[]
}

export const DIAGRAM_CAPTION = 'Hourly candles from the records. Market data provided by CoinGecko.'

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const price = (v: unknown): v is number => num(v) && v > 0
const optPrice = (v: unknown): number | null | undefined => (v === null || v === undefined ? null : price(v) ? v : undefined)
const str = (v: unknown, max = 64): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

function parseCandle(v: unknown): Candle | null {
  if (typeof v !== 'object' || v === null) return null
  const c = v as Record<string, unknown>
  if (!num(c.open_ts) || !num(c.close_ts) || !price(c.o) || !price(c.h) || !price(c.l) || !price(c.c)) return null
  if (c.h < c.l || c.close_ts <= c.open_ts) return null
  return { c: c.c, close_ts: c.close_ts, h: c.h, l: c.l, o: c.o, open_ts: c.open_ts }
}

/**
 * The server's `diagram`, checked field by field. Anything malformed (fewer than 2 or more than 120 candles, no entry
 * price, an unknown side) gives null, and the reply shows exactly as it would without one.
 */
export function parseDiagram(v: unknown): CoachDiagram | null {
  if (typeof v !== 'object' || v === null) return null
  const d = v as Record<string, unknown>
  if (!str(d.label, 16) || !str(d.market) || (d.side !== 'long' && d.side !== 'short') || !str(d.status, 24)) return null
  if (!num(d.leverage) || !Number.isInteger(d.leverage) || d.leverage < 1 || d.leverage > 125) return null
  if (!num(d.entry_ts)) return null
  if (!Array.isArray(d.candles) || d.candles.length < 2 || d.candles.length > 120) return null
  const candles = d.candles.map(parseCandle)
  if (candles.some((c) => c === null)) return null
  const l = d.levels as Record<string, unknown> | null | undefined
  if (typeof l !== 'object' || l === null || !price(l.entry)) return null
  const levels = {
    entry: l.entry,
    exit: optPrice(l.exit),
    last_close: optPrice(l.last_close),
    liquidation: optPrice(l.liquidation),
    stop: optPrice(l.stop),
    target: optPrice(l.target),
  }
  if (Object.values(levels).some((x) => x === undefined)) return null
  return {
    candles: candles as Candle[],
    entry_ts: d.entry_ts,
    exit_reason: str(d.exit_reason, 32) ? d.exit_reason : null,
    exit_ts: num(d.exit_ts) ? d.exit_ts : null,
    label: d.label,
    leverage: d.leverage,
    levels: levels as CoachDiagram['levels'],
    market: d.market,
    placed_ts: num(d.placed_ts) ? d.placed_ts : null,
    side: d.side,
    status: d.status,
  }
}

const STATUS_WORD: Record<string, string> = { CANCELLED: 'Cancelled', CLOSED: 'Closed', OPEN: 'Open', PENDING: 'Pending' }
const EXIT_WORD: Record<string, string> = {
  GAP: 'data gap',
  LIQUIDATED: 'liquidated',
  MANUAL: 'closed by you',
  SL: 'stop hit',
  TIMEOUT: 'time limit reached',
  TP: 'target hit',
}

/** "T3 · BTC long 1× · Open", "T3 · BTC short 5× · Closed, stop hit". */
export function diagramHeader(d: CoachDiagram): string {
  const base = d.market.split('-')[0] ?? d.market
  const status = STATUS_WORD[d.status] ?? d.status
  const why = d.exit_reason ? EXIT_WORD[d.exit_reason] : undefined
  return `${d.label} · ${base} ${d.side} ${d.leverage}× · ${status}${why ? `, ${why}` : ''}`
}

export type LevelTone = 'neutral' | 'up' | 'down' | 'muted'
export interface ChartLevel {
  price: number
  label: string
  tone: LevelTone
  dashed?: boolean
}
export interface ChartMarker {
  index: number
  price: number
  label: string
}

/** The horizontal lines: Entry, Stop (red), Target (green), Exit (dashed), Liquidation (red, dashed), Last close. */
export function diagramLevels(d: CoachDiagram): ChartLevel[] {
  const out: ChartLevel[] = []
  const add = (name: string, p: number | null, tone: LevelTone, dashed = false) => {
    if (p !== null) out.push({ label: `${name} ${usd(p)}`, price: p, tone, ...(dashed ? { dashed } : {}) })
  }
  const v = d.levels
  add('Entry', v.entry, 'neutral')
  add('Stop', v.stop, 'down')
  add('Target', v.target, 'up')
  add('Exit', v.exit, 'neutral', true)
  add('Liquidation', v.liquidation, 'down', true)
  if (d.status === 'OPEN') add('Last close', v.last_close, 'muted', true)
  return out
}

/** The candle that holds `ts` (open ≤ ts < close), else the last one that opened by then; -1 if none. */
function candleAt(candles: readonly Candle[], ts: number): number {
  let best = -1
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!
    if (c.open_ts <= ts && ts < c.close_ts) return i
    if (c.open_ts <= ts) best = i
  }
  return best
}

/** A marker at the entry candle and, once closed, at the exit candle. */
export function diagramMarkers(d: CoachDiagram): ChartMarker[] {
  const out: ChartMarker[] = []
  const e = candleAt(d.candles, d.entry_ts)
  if (e >= 0) out.push({ index: e, label: 'Entry', price: d.levels.entry })
  if (d.exit_ts !== null && d.levels.exit !== null && d.status !== 'OPEN') {
    const x = candleAt(d.candles, d.exit_ts)
    if (x >= 0) out.push({ index: x, label: 'Exit', price: d.levels.exit })
  }
  return out
}

