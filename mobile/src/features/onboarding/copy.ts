// T-PD-19: every word of the mascot onboarding, the eight paradoxes (docs/tasks/T-PD-19.md, copy fixed there). Pure; no
// React. Nothing here is scored or stored: any choice leads on.

/** The mascot's name in copy. The founder may change it; it lives only here. */
export const MASCOT_NAME = 'Folio'

export type HeroStep = { kind: 'hero'; id: 'welcome' | 'ready'; bubble: string; button: string }
export type QuestionStep = {
  kind: 'q'
  id: string
  /** The paradox, for the accessibility label of the progress. */
  title: string
  bubble: string
  choices: readonly [string, string]
  /** The index of the choice the answer agrees with. */
  right: 0 | 1
  answer: string
  /** What Folio says after Check when the other choice was picked (T-PD-20 addendum). */
  wrong: string
}
export type Step = HeroStep | QuestionStep

const q = (
  id: string,
  title: string,
  bubble: string,
  choices: [string, string],
  answer: string,
  wrong: string,
): QuestionStep => ({
  answer,
  bubble,
  choices,
  id,
  kind: 'q',
  right: 0,
  title,
  wrong,
})

export const STEPS: readonly Step[] = [
  {
    bubble: `Hi, I'm ${MASCOT_NAME}! Before we trade, let me show you 8 things that feel backwards. They take two minutes.`,
    button: "Let's go",
    id: 'welcome',
    kind: 'hero',
  },
  q(
    'wrong',
    'Being wrong',
    'Your trade hits the stop you planned. What do you do?',
    ['Take the planned loss', 'Move the stop and hope'],
    'Take it. Being wrong is part of the job. One result is noise. Your system is the signal.',
    'Not quite. Hoping is not a plan. Take the loss you planned. One result is noise.',
  ),
  q(
    'effort',
    'Effort',
    'You want to trade better. What helps more?',
    ['Decide my rules, then step away', 'Watch the chart all day'],
    'More screen time is not more skill. Set the plan, then let it work. A free mind sticks to its plan.',
    'Not quite. More screen time is not more skill. Set the plan, then let it work.',
  ),
  q(
    'success',
    'Success',
    'You won three trades in a row. What does that prove?',
    ['Not much yet', 'My setup works'],
    'Wins and losses are noise. Testing the same setup again and again is the signal.',
    'Not quite. Three wins can be luck. Testing the same setup again and again is the signal.',
  ),
  q(
    'process',
    'Process over outcome',
    'Which trade would you rather have?',
    ['Followed my plan, lost', 'Broke my plan, won'],
    'The first one. I grade one thing: did you follow your plan? A lucky win teaches a bad habit.',
    'Careful! A lucky win teaches a bad habit. I grade one thing: did you follow your plan?',
  ),
  q(
    'experience',
    'Learning by experience',
    'A trade just closed at a loss. What is it?',
    ['A data point', 'A failure'],
    'A data point. Your diary keeps every one, so you learn from the record and not from the mood.',
    'Not a failure. It is a data point. Your diary keeps every one, so you learn from the record.',
  ),
  q(
    'knowledge',
    'Knowledge and complexity',
    'Your chart has two indicators. Should you add five more?',
    ['Only if it improves my decisions', 'Yes, more is safer'],
    'More information helps only when it improves your next decision. Here you get plain rules, tested on history.',
    'Not quite. More is not safer. Information helps only when it improves your next decision.',
  ),
  q(
    'history',
    'Historical probability',
    'A rule worked last year. Will it work next month?',
    ['Nobody knows. Keep testing', 'Yes, history repeats'],
    'Markets change. An edge is a guess you keep checking. That is why I show past results as a record, not a promise.',
    'Not quite. History is a record, not a promise. Markets change, so keep checking.',
  ),
  q(
    'discipline',
    'Discipline',
    'When is the best time to decide your stop and size?',
    ['Before the trade, while calm', 'During the trade'],
    'Before. Willpower runs out. Write your limits once and I hold you to them.',
    'Not quite. In the middle of a trade, emotions decide. Set your limits before, while calm.',
  ),
  {
    bubble: "That's all 8! You start with paper money, so mistakes cost nothing real.",
    // T-PD-25 §4: the last screen's primary button opens Play on its Learn view.
    button: 'Start with Learn',
    id: 'ready',
    kind: 'hero',
  },
]

export const TOTAL_STEPS = STEPS.length

/** Under the last bubble. */
export const SMALL_PRINT = 'Paper trading uses virtual money. Historical research, not financial advice.'

/** The replay row in Profile, under About. */
export const PARADOX_ROW = 'The 8 paradoxes'

export const SKIP = 'Skip'
/** T-PD-25 §4: the last screen's secondary button, under "Start with Learn"; it opens Discover. */
export const LOOK_AROUND = 'Look around'
export const CHECK = 'Check'
export const CONTINUE = 'Continue'

/** True after Check when the choice picked is not the one Folio agrees with. Nothing is scored or stored. */
export function pickedWrong(s: Step, chosen: 0 | 1 | null, checked: boolean): boolean {
  return s.kind === 'q' && checked && chosen !== null && chosen !== s.right
}

/** The bubble: the question; after Check, Folio's answer, or the other callout when the other choice was picked. */
export function stepBubble(s: Step, checked: boolean, chosen: 0 | 1 | null = null): string {
  if (s.kind !== 'q' || !checked) return s.bubble
  return pickedWrong(s, chosen, checked) ? s.wrong : s.answer
}

/** Said to a screen reader with the callout, and the text alternative of the cross. */
export const NOT_QUITE = 'Not quite'
/** The text alternative of the tick. */
export const THE_ANSWER = 'The answer'

/** What a screen reader hears after a wrong pick: "Not quite" and the callout, without saying "Not quite" twice. */
export function wrongAnnouncement(s: QuestionStep): string {
  return s.wrong.startsWith(NOT_QUITE) ? s.wrong : `${NOT_QUITE}. ${s.wrong}`
}

/** A choice's accessible name. After Check it says which one is the answer and which one was a wrong pick. */
export function choiceLabel(label: string, st: { checked: boolean; right: boolean; selected: boolean }): string {
  if (!st.checked) return label
  if (st.right) return `${label}. ${THE_ANSWER}`
  return st.selected ? `${label}. ${NOT_QUITE}` : label
}

/** The one big button. A question's Check waits for a choice; after Check any choice continues. */
export function primaryButton(s: Step, st: { chosen: 0 | 1 | null; checked: boolean }): { label: string; enabled: boolean } {
  if (s.kind === 'hero') return { enabled: true, label: s.button }
  if (st.checked) return { enabled: true, label: CONTINUE }
  return { enabled: st.chosen !== null, label: CHECK }
}

/** "Step 3 of 10", for the progress bar's accessibility value. */
export const progressText = (i: number) => `Step ${i + 1} of ${TOTAL_STEPS}`
