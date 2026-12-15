import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/features/data/api'

import {
  addReply,
  addUser,
  canSend,
  CLEAR_CHAT,
  coachFailure,
  COACH_INTRO,
  CONSENT_NO,
  CHAT_RESET,
  CONSENT_TEXT,
  CONSENT_VERSION,
  consentId,
  dropConsent,
  giveConsent,
  hasConsent,
  CONSENT_YES,
  initialChat,
  LIMIT_TEXT,
  MAX_CHARS,
  MAX_MESSAGES,
  NO_REPLY,
  NOT_CONFIGURED,
  requestBody,
  UNDER_INPUT,
} from './coach'
import { postCoach } from './coach-api'

// T-PD-28 B: the coach chat's copy, the request it sends, and each state of the answer.

describe('copy, exactly', () => {
  it('the first message, the consent sheet, the states and the line under the input', () => {
    // T-PD-30 (finding 7): the exact wording; it names what is sent and claims no plan or diary context.
    expect(COACH_INTRO).toBe(
      'I read your paper trades. Before any feedback I ask a few exact questions. Which trade do you want to look at?',
    )
    expect(CONSENT_TEXT).toBe(
      'Your messages in this chat and your last 30 paper trades are sent to Anthropic (Claude) to write the reply. Continue?',
    )
    expect([CONSENT_YES, CONSENT_NO]).toEqual(['Continue', 'Not now'])
    expect(NOT_CONFIGURED).toBe('The AI Coach is not switched on yet.')
    expect(LIMIT_TEXT).toBe('Daily limit reached. Try again tomorrow (UTC).')
    expect(NO_REPLY).toBe('No reply. Try again.')
    expect(UNDER_INPUT).toBe('Feedback on your own records. Not financial advice.')
    expect(CLEAR_CHAT).toBe('Clear chat')
  })
})

describe('the conversation', () => {
  it('starts with the local first message', () => {
    expect(initialChat()).toEqual([{ content: COACH_INTRO, local: true, role: 'assistant' }])
  })

  it('the request: consent true, the local first message left out, at most 20 messages of 2,000 characters', () => {
    let chat = initialChat()
    for (let i = 0; i < 15; i++) chat = addReply(addUser(chat, `q${i}`), `a${i}`)
    const body = requestBody(addUser(chat, 'x'.repeat(2500)))
    expect(body.consent).toBe(true)
    // 31 messages: the last 20 begin with a reply, which is dropped so the request starts with the user.
    expect(body.messages).toHaveLength(MAX_MESSAGES - 1)
    expect(requestBody(addUser(addUser(chat, 'y'), 'z')).messages).toHaveLength(MAX_MESSAGES)
    expect(body.messages.at(-1)).toEqual({ content: 'x'.repeat(MAX_CHARS), role: 'user' })
    expect(body.messages.some((m) => m.content === COACH_INTRO)).toBe(false)
    expect(Object.keys(body.messages[0]!).sort()).toEqual(['content', 'role'])
  })

  it('the request starts with a user message', () => {
    const chat = addUser(addReply(addUser(initialChat(), 'first'), 'reply'), 'second')
    expect(requestBody(chat).messages[0]!.role).toBe('user')
  })

  it('send needs text, up to 2,000 characters, and no send in flight', () => {
    expect(canSend('  ', false)).toBe(false)
    expect(canSend('Trade 3', false)).toBe(true)
    expect(canSend('Trade 3', true)).toBe(false)
    expect(canSend('x'.repeat(2001), false)).toBe(false)
  })
})

describe('each state of the answer', () => {
  const e = (status: number, code: string) => new ApiError(status, code, 'server text')
  it('503 COACH_NOT_CONFIGURED: not switched on, no retry', () => {
    expect(coachFailure(e(503, 'COACH_NOT_CONFIGURED'))).toEqual({ kind: 'not_configured', retry: false, text: NOT_CONFIGURED })
  })
  it('429: daily limit, no retry', () => {
    expect(coachFailure(e(429, 'COACH_LIMIT'))).toEqual({ kind: 'limit', retry: false, text: LIMIT_TEXT })
  })
  it('504 and network errors: no reply, with retry', () => {
    for (const x of [e(504, 'COACH_TIMEOUT'), e(0, 'NETWORK')])
      expect(coachFailure(x)).toEqual({ kind: 'no_reply', retry: true, text: NO_REPLY })
  })
  it('locked plan access: the paywall state', () => {
    expect(coachFailure(e(402, 'PLAN_REQUIRED')).kind).toBe('locked')
    expect(coachFailure(e(403, 'DIARY_LOCKED')).kind).toBe('locked')
  })
  it('consent missing: ask again', () => {
    expect(coachFailure(e(400, 'COACH_CONSENT_REQUIRED')).kind).toBe('consent')
  })
  it('anything else: plain words, never the server text', () => {
    const f = coachFailure(e(500, 'HTTP_500'))
    expect(f.kind).toBe('other')
    expect(f.text).not.toContain('server text')
    expect(coachFailure(new Error('x')).text).not.toBe('')
  })
})

describe('the API call', () => {
  it('POSTs /v1/diary/coach with the body and a timeout past the server 25 s', async () => {
    const send = vi.fn(async () => ({ reply: 'Which entry time?' }))
    const r = await postCoach('tok', requestBody(addUser(initialChat(), 'hi')), send)
    expect(r).toEqual({ reply: 'Which entry time?', replySig: undefined })
    expect(send).toHaveBeenCalledWith('/v1/diary/coach', {
      auth: true,
      body: { consent: true, messages: [{ content: 'hi', role: 'user' }] },
      method: 'POST',
      timeoutMs: 30_000,
      token: 'tok',
    })
  })
  it('an answer without a reply string is not shown', async () => {
    await expect(postCoach('tok', requestBody(addUser(initialChat(), 'hi')), vi.fn(async () => ({ nope: 1 })))).rejects.toMatchObject({
      code: 'BAD_RESPONSE',
    })
  })
})

describe('T-PD-30 (finding 7): consent per signed-in wallet and disclosure version', () => {
  it("wallet A's consent does not cover wallet B", () => {
    const given = giveConsent([], 'WalletA')
    expect(hasConsent(given, 'WalletA')).toBe(true)
    expect(hasConsent(given, 'WalletB')).toBe(false)
  })
  it('a consent to an older wording (or the old device-wide flag) does not count', () => {
    expect(hasConsent(['WalletA:v1'], 'WalletA')).toBe(false)
    expect(consentId('WalletA')).toBe(`WalletA:v${CONSENT_VERSION}`)
    expect(CONSENT_VERSION).toBeGreaterThanOrEqual(3)
    // T-PD-36: a consent given to the OpenAI wording (v2) asks again.
    expect(hasConsent(['WalletA:v2'], 'WalletA')).toBe(false)
    expect(CONSENT_TEXT).not.toContain('OpenAI')
  })
  it('a consent refusal from the server drops only that wallet', () => {
    const given = giveConsent(giveConsent([], 'WalletA'), 'WalletB')
    const after = dropConsent(given, 'WalletA')
    expect(hasConsent(after, 'WalletA')).toBe(false)
    expect(hasConsent(after, 'WalletB')).toBe(true)
  })
  it('giving it twice keeps one id', () => {
    expect(giveConsent(giveConsent([], 'W'), 'W')).toEqual([consentId('W')])
  })
  it('the disclosure claims no plan or diary context', () => {
    expect(CONSENT_TEXT).not.toMatch(/plan|diary|Nothing else/i)
    expect(COACH_INTRO).not.toMatch(/plan|diary/i)
  })
})

describe('T-PD-32: signed assistant turns and a refused history', () => {
  it('keeps the reply_sig the server returns with each reply', async () => {
    const send = vi.fn(async () => ({ reply: 'Which entry time?', reply_sig: 'sig-1' }))
    expect(await postCoach('tok', requestBody(addUser(initialChat(), 'hi')), send)).toEqual({
      reply: 'Which entry time?',
      replySig: 'sig-1',
    })
  })

  it('sends each assistant turn back with its reply_sig, exactly as written; never the fixed first message', () => {
    const long = 'r'.repeat(2500)
    const chat = addUser(addReply(addUser(initialChat(), 'first'), long, 'sig-1'), 'second')
    expect(requestBody(chat).messages).toEqual([
      { content: 'first', role: 'user' },
      { content: long, reply_sig: 'sig-1', role: 'assistant' },
      { content: 'second', role: 'user' },
    ])
    expect(requestBody(chat).messages.some((m) => m.content === COACH_INTRO)).toBe(false)
  })

  it('a reply without a signature is kept without one (the server then refuses the history)', () => {
    const chat = addUser(addReply(addUser(initialChat(), 'a'), 'b'), 'c')
    expect(requestBody(chat).messages[1]).toEqual({ content: 'b', role: 'assistant' })
  })

  it('400 COACH_BAD_HISTORY: reset, with exactly "Chat reset. Start again."', () => {
    expect(CHAT_RESET).toBe('Chat reset. Start again.')
    expect(coachFailure(new ApiError(400, 'COACH_BAD_HISTORY', 'x'))).toEqual({ kind: 'reset', retry: false, text: CHAT_RESET })
    expect(coachFailure(new ApiError(400, 'OTHER', 'x')).kind).toBe('other')
  })
})
