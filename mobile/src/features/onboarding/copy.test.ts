import { describe, expect, it } from 'vitest'

import {
  choiceLabel,
  MASCOT_NAME,
  NOT_QUITE,
  PARADOX_ROW,
  pickedWrong,
  LOOK_AROUND,
  primaryButton,
  type QuestionStep,
  SMALL_PRINT,
  STEPS,
  stepBubble,
  THE_ANSWER,
  TOTAL_STEPS,
  wrongAnnouncement,
} from './copy'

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
  it("screen 1 says Let's go, screen 10 says Start with Learn (T-PD-25), with Look around under it", () => {
    expect(primaryButton(STEPS[0], { checked: false, chosen: null })).toEqual({ enabled: true, label: "Let's go" })
    expect(primaryButton(STEPS[9], { checked: false, chosen: null })).toEqual({ enabled: true, label: 'Start with Learn' })
    expect(LOOK_AROUND).toBe('Look around')
  })

  it('a question: Check (off until a choice), then Continue whichever choice was made', () => {
    const q = STEPS[1]
    expect(primaryButton(q, { checked: false, chosen: null })).toEqual({ enabled: false, label: 'Check' })
    expect(primaryButton(q, { checked: false, chosen: 1 })).toEqual({ enabled: true, label: 'Check' })
    expect(primaryButton(q, { checked: true, chosen: 1 })).toEqual({ enabled: true, label: 'Continue' })
    expect(primaryButton(q, { checked: true, chosen: 0 })).toEqual({ enabled: true, label: 'Continue' })
  })
})

// T-PD-20 addendum: what Folio says when the other choice was picked. Exact, from docs/tasks/T-PD-20.md.
describe('T-PD-20 addendum: the eight wrong-answer callouts, exact', () => {
  const questions = STEPS.filter((s): s is QuestionStep => s.kind === 'q')

  it('screens 2 to 9, in order', () => {
    expect(questions.map((s) => s.wrong)).toEqual([
      'Not quite. Hoping is not a plan. Take the loss you planned. One result is noise.',
      'Not quite. More screen time is not more skill. Set the plan, then let it work.',
      'Not quite. Three wins can be luck. Testing the same setup again and again is the signal.',
      'Careful! A lucky win teaches a bad habit. I grade one thing: did you follow your plan?',
      'Not a failure. It is a data point. Your diary keeps every one, so you learn from the record.',
      'Not quite. More is not safer. Information helps only when it improves your next decision.',
      'Not quite. History is a record, not a promise. Markets change, so keep checking.',
      'Not quite. In the middle of a trade, emotions decide. Set your limits before, while calm.',
    ])
  })

  it('the bubble shows the wrong callout only after Check and only for the other choice', () => {
    for (const s of questions) {
      const other = s.right === 0 ? 1 : 0
      expect(stepBubble(s, true, other), s.id).toBe(s.wrong)
      expect(stepBubble(s, true, s.right), s.id).toBe(s.answer)
      expect(stepBubble(s, true), s.id).toBe(s.answer)
      expect(stepBubble(s, false, other), s.id).toBe(s.bubble)
      expect(pickedWrong(s, other, true), s.id).toBe(true)
      expect(pickedWrong(s, null, true), s.id).toBe(false)
    }
    expect(pickedWrong(STEPS[0], 1, true)).toBe(false)
  })

  it('the button is Continue after a wrong pick too', () => {
    for (const s of questions) {
      expect(primaryButton(s, { checked: true, chosen: s.right === 0 ? 1 : 0 })).toEqual({ enabled: true, label: 'Continue' })
    }
  })

  it('a screen reader hears "Not quite" and the callout, once', () => {
    expect(NOT_QUITE).toBe('Not quite')
    for (const s of questions) {
      const said = wrongAnnouncement(s)
      expect(said.startsWith('Not quite'), s.id).toBe(true)
      expect(said.endsWith(s.wrong), s.id).toBe(true)
      expect(said.match(/Not quite/g), s.id).toHaveLength(1)
    }
    expect(wrongAnnouncement(questions[3])).toBe(
      'Not quite. Careful! A lucky win teaches a bad habit. I grade one thing: did you follow your plan?',
    )
  })

  it('the tick and the cross have words, so colour is never the only signal', () => {
    expect(THE_ANSWER).toBe('The answer')
    expect(choiceLabel('Take the planned loss', { checked: false, right: true, selected: true })).toBe('Take the planned loss')
    expect(choiceLabel('Take the planned loss', { checked: true, right: true, selected: false })).toBe(
      'Take the planned loss. The answer',
    )
    expect(choiceLabel('Move the stop and hope', { checked: true, right: false, selected: true })).toBe(
      'Move the stop and hope. Not quite',
    )
    expect(choiceLabel('Move the stop and hope', { checked: true, right: false, selected: false })).toBe(
      'Move the stop and hope',
    )
  })
})
