import { describe, expect, it, vi } from 'vitest'

import {
  addReply,
  addUser,
  type CoachDiagram,
  DIAGRAM_CAPTION,
  diagramHeader,
  diagramLevels,
  diagramMarkers,
  HOW_TO_BODY,
  HOW_TO_CHIPS_LABEL,
  HOW_TO_TITLE,
  HOW_TO_USE,
  initialChat,
  parseDiagram,
  requestBody,
  showHowTo,
  STARTER_PROMPTS,
  starterDraft,
  UNDER_INPUT,
} from './coach'
import { postCoach } from './coach-api'

// T-PD-42: the how-to-use card with three starter prompts, and the trade chart under a reply.
const M = 1_000_000
const H = 3600
const T0 = 1_765_000_000 - (1_765_000_000 % H)
const candle = (i: number, p: number) => ({ c: p * M, close_ts: T0 + (i + 1) * H, h: (p + 1) * M, l: (p - 1) * M, o: p * M, open_ts: T0 + i * H })
const raw = (over: Record<string, unknown> = {}) => ({
  candles: [0, 1, 2, 3, 4, 5].map((i) => candle(i, 100 + i)),
  entry_ts: T0 + 2 * H,
  exit_reason: 'SL',
  exit_ts: T0 + 4 * H + 600,
  label: 'T3',
  leverage: 1,
  levels: { entry: 102 * M, exit: 98 * M, last_close: null, liquidation: null, stop: 98 * M, target: 110 * M },
  market: 'BTC-USD-1H',
  placed_ts: T0 + H,
  side: 'long',
  status: 'CLOSED',
  ...over,
})

describe('how-to-use card, exact copy', () => {
  it('title, body, chips label, three prompts, header button; the footer line stays', () => {
    expect(HOW_TO_TITLE).toBe('How to get the most from AI Coach')
    expect(HOW_TO_BODY).toEqual([
      'AI Coach judges your decisions, not your results. A trade that made money can still be a poor decision, and a loss can be a good one.',
      'It reviews each trade against what the chart showed when you placed it: the candle, your entry, stop, target and size.',
      'Ask about one trade at a time and answer its questions honestly. The feedback is only as good as your answers.',
    ])
    expect(HOW_TO_CHIPS_LABEL).toBe('Try one of these')
    expect(STARTER_PROMPTS).toEqual([
      'Review my last trade: was the decision sound, whatever the result?',
      'Did I stick to my stop and target on my last three trades?',
      'What mistake do I repeat most, and what has it cost me?',
    ])
    expect(HOW_TO_USE).toBe('How to use')
    expect(UNDER_INPUT).toBe('Feedback on your own records. Not financial advice.')
  })

  it('shown while the chat holds no user message (first visit, after Clear chat); hidden after one', () => {
    expect(showHowTo(initialChat())).toBe(true)
    const sent = addUser(initialChat(), 'hi')
    expect(showHowTo(sent)).toBe(false)
    expect(showHowTo(addReply(sent, 'Which trade?'))).toBe(false)
    // "Clear chat" sets the chat back to initialChat().
    expect(showHowTo(initialChat())).toBe(true)
  })

  it('a chip fills the message field and sends nothing', async () => {
    const send = vi.fn()
    const chat = initialChat()
    const draft = starterDraft(1)
    expect(draft).toBe(STARTER_PROMPTS[1])
    expect(chat).toEqual(initialChat())
    expect(send).not.toHaveBeenCalled()
    expect(starterDraft(7)).toBe('')
  })
})

describe('trade chart under a reply', () => {
  it('a diagram is parsed from the answer and kept with that reply', async () => {
    const send = vi.fn(async () => ({ diagram: raw(), reply: 'Look at T3.', reply_sig: 'sig1' }))
    const r = await postCoach('tok', requestBody(addUser(initialChat(), 'hi')), send)
    expect(r.diagram?.label).toBe('T3')
    expect(r.diagram?.candles).toHaveLength(6)
    const chat = addReply(addUser(initialChat(), 'hi'), r.reply, r.replySig, r.diagram)
    expect(chat.at(-1)!.diagram).toEqual(r.diagram)
  })

  it('is never sent back: history messages stay { role, content, reply_sig }', () => {
    const d = parseDiagram(raw())!
    const chat = addUser(addReply(addUser(initialChat(), 'hi'), 'Look at T3.', 'sig1', d), 'why?')
    const body = requestBody(chat)
    expect(JSON.stringify(body)).not.toContain('diagram')
    expect(JSON.stringify(body)).not.toContain('candles')
    for (const m of body.messages) expect(Object.keys(m).every((k) => ['content', 'reply_sig', 'role'].includes(k))).toBe(true)
    expect(body.messages[1]).toEqual({ content: 'Look at T3.', reply_sig: 'sig1', role: 'assistant' })
  })

  it('a malformed diagram is ignored; the reply renders as today', async () => {
    expect(parseDiagram(raw({ candles: [candle(0, 100)] }))).toBeNull()
    expect(parseDiagram(raw({ levels: { stop: 98 * M } }))).toBeNull()
    expect(parseDiagram(raw({ candles: 'x' }))).toBeNull()
    expect(parseDiagram(raw({ side: 'up' }))).toBeNull()
    expect(parseDiagram(raw({ candles: Array.from({ length: 121 }, (_, i) => candle(i, 100)) }))).toBeNull()
    expect(parseDiagram(null)).toBeNull()
    const send = vi.fn(async () => ({ diagram: raw({ candles: [] }), reply: 'Hi.' }))
    const r = await postCoach('tok', requestBody(addUser(initialChat(), 'hi')), send)
    expect(r).toEqual({ diagram: undefined, reply: 'Hi.', replySig: undefined })
    expect(addReply(initialChat(), r.reply, r.replySig, r.diagram).at(-1)).toEqual({ content: 'Hi.', role: 'assistant' })
  })

  it('header, lines and markers: "T3 · BTC long 1× · Closed, stop hit"', () => {
    const d = parseDiagram(raw())!
    expect(diagramHeader(d)).toBe('T3 · BTC long 1× · Closed, stop hit')
    expect(diagramLevels(d).map((l) => [l.label, l.tone, !!l.dashed])).toEqual([
      ['Entry $102.00', 'neutral', false],
      ['Stop $98.00', 'down', false],
      ['Target $110.00', 'up', false],
      ['Exit $98.00', 'neutral', true],
    ])
    expect(diagramMarkers(d)).toEqual([
      { index: 2, label: 'Entry', price: 102 * M },
      { index: 4, label: 'Exit', price: 98 * M },
    ])
    expect(DIAGRAM_CAPTION).toBe('Hourly candles from the records. Market data provided by CoinGecko.')
  })

  it('an open short at 5×: liquidation and a dashed last close, no exit marker', () => {
    const d: CoachDiagram = parseDiagram(
      raw({
        exit_reason: null,
        exit_ts: null,
        leverage: 5,
        levels: { entry: 102 * M, exit: null, last_close: 105 * M, liquidation: 122_400_000, stop: 106 * M, target: null },
        side: 'short',
        status: 'OPEN',
      }),
    )!
    expect(diagramHeader(d)).toBe('T3 · BTC short 5× · Open')
    expect(diagramLevels(d).map((l) => [l.label, l.tone, !!l.dashed])).toEqual([
      ['Entry $102.00', 'neutral', false],
      ['Stop $106.00', 'down', false],
      ['Liquidation $122.40', 'down', true],
      ['Last close $105.00', 'muted', true],
    ])
    expect(diagramMarkers(d)).toEqual([{ index: 2, label: 'Entry', price: 102 * M }])
  })
})
