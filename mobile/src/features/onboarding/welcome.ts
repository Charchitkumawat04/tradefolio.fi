import { utcTime } from '@/features/data/format'

// Onboarding words and rules (T-DT-05 A-03, A-18, A-20), kept pure so they are tested without a screen.

/** Status-bar icons: light on the dark welcome step, dark on the white challenge step (A-03). */
export function onboardingStatusBar(step: 'welcome' | 'challenge'): 'light' | 'dark' {
  return step === 'welcome' ? 'light' : 'dark'
}

/** The welcome footnote (A-20): no swap promise; the notice stays. */
export const WELCOME_FOOTNOTE = "Paper trading by default · Past results don't guarantee future results"

/**
 * When the prices on the welcome card were last updated at the source, as "as of HH:MM UTC" (A-20). The oldest of the
 * quotes shown, so the line never claims a newer time than any price has. Null until a quote has arrived.
 */
export function pricesAsOf(sourceUpdatedTs: (number | undefined)[]): string | null {
  const ts = sourceUpdatedTs.filter((t): t is number => typeof t === 'number' && Number.isFinite(t))
  if (!ts.length) return null
  return `as of ${utcTime(Math.min(...ts))}`
}

/** The challenge step's heading and line (A-18): the card asks the question, so the step does not ask it again. */
export const CHALLENGE_INTRO = {
  body: "A real moment from SOL's history. The next 24 hours stay hidden until you answer.",
  title: 'A real history challenge',
}
