import { describe, expect, it } from 'vitest'

import { MASCOT_NAME, PARADOX_ROW, primaryButton, SMALL_PRINT, STEPS, stepBubble, TOTAL_STEPS } from './copy'

// T-PD-19: the mascot onboarding's words are fixed in docs/tasks/T-PD-19.md. This pins every bubble and the small print.

describe('T-PD-19 copy, exact', () => {
  it('the mascot has one name, kept in one constant', () => {
    expect(MASCOT_NAME).toBe('Folio')
  })

  it('ten screens: the welcome, eight two-choice questions, the end', () => {
    expect(TOTAL_STEPS).toBe(10)
    expect(STEPS.map((s) => s.kind)).toEqual(['hero', 'q', 'q', 'q', 'q', 'q', 'q', 'q', 'q', 'hero'])
  })

  it('the ten bubbles, before any answer', () => {
    expect(STEPS.map((s) => stepBubble(s, false))).toEqual([
      "Hi, I'm Folio! Before we trade, let me show you 8 things that feel backwards. They take two minutes.",
      'Your trade hits the stop you planned. What do you do?',
      'You want to trade better. What helps more?',
      'You won three trades in a row. What does that prove?',
      'Which trade would you rather have?',
      'A trade just closed at a loss. What is it?',
      'Your chart has two indicators. Should you add five more?',
      'A rule worked last year. Will it work next month?',
      'When is the best time to decide your stop and size?',
      "That's all 8! You start with paper money, so mistakes cost nothing real.",
    ])
  })

  it("the choices (the right one first, as in the packet) and Folio's eight answers", () => {
    const qs = STEPS.filter((s) => s.kind === 'q')
    expect(qs.map((s) => s.choices)).toEqual([
      ['Take the planned loss', 'Move the stop and hope'],
      ['Decide my rules, then step away', 'Watch the chart all day'],
      ['Not much yet', 'My setup works'],
      ['Followed my plan, lost', 'Broke my plan, won'],
      ['A data point', 'A failure'],
      ['Only if it improves my decisions', 'Yes, more is safer'],
      ['Nobody knows. Keep testing', 'Yes, history repeats'],
      ['Before the trade, while calm', 'During the trade'],
    ])
    expect(qs.every((s) => s.right === 0)).toBe(true)
    expect(qs.map((s) => stepBubble(s, true))).toEqual([
      'Take it. Being wrong is part of the job. One result is noise. Your system is the signal.',
      'More screen time is not more skill. Set the plan, then let it work. A free mind sticks to its plan.',
      'Wins and losses are noise. Testing the same setup again and again is the signal.',
      'The first one. I grade one thing: did you follow your plan? A lucky win teaches a bad habit.',
      'A data point. Your diary keeps every one, so you learn from the record and not from the mood.',
      'More information helps only when it improves your next decision. Here you get plain rules, tested on history.',
      'Markets change. An edge is a guess you keep checking. That is why I show past results as a record, not a promise.',
      'Before. Willpower runs out. Write your limits once and I hold you to them.',
    ])
  })

  it('the small print on the last screen, and the Profile row', () => {
    expect(SMALL_PRINT).toBe('Paper trading uses virtual money. Historical research, not financial advice.')
    expect(PARADOX_ROW).toBe('The 8 paradoxes')
  })

  it('no profit or accuracy promise, no streaks or points, no refund sentence', () => {
    const all = JSON.stringify([STEPS, SMALL_PRINT])
    // "A data point" is in the fixed copy; scoring "points" are not.
    expect(all).not.toMatch(/\b(profit\w*|guarantee\w*|you will win|streak\w*|points|score[ds]?|refund\w*)\b/i)
  })
})

describe('T-PD-19 the one big button', () => {
  it("screen 1 says Let's go, screen 10 says Start", () => {
    expect(primaryButton(STEPS[0], { checked: false, chosen: null })).toEqual({ enabled: true, label: "Let's go" })
    expect(primaryButton(STEPS[9], { checked: false, chosen: null })).toEqual({ enabled: true, label: 'Start' })
  })

  it('a question: Check (off until a choice), then Continue whichever choice was made', () => {
    const q = STEPS[1]
    expect(primaryButton(q, { checked: false, chosen: null })).toEqual({ enabled: false, label: 'Check' })
    expect(primaryButton(q, { checked: false, chosen: 1 })).toEqual({ enabled: true, label: 'Check' })
    expect(primaryButton(q, { checked: true, chosen: 1 })).toEqual({ enabled: true, label: 'Continue' })
    expect(primaryButton(q, { checked: true, chosen: 0 })).toEqual({ enabled: true, label: 'Continue' })
  })
})
