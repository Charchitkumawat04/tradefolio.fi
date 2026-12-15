// T-PD-19: where the app opens. The mascot onboarding (/welcome) comes first until it is finished on this device.
// T-PD-24: the earlier onboarding (/onboarding, with the history challenge) is removed, so `onboarded` no longer
// routes anywhere; Start and Skip still set it. Pure.

export type EntryRoute = '/welcome' | '/discover'

export function entryRoute(s: { onboarded: boolean; onboardingV1Done: boolean }): EntryRoute {
  return s.onboardingV1Done ? '/discover' : '/welcome'
}

/** What the last screen's buttons and Skip write to the device store. */
export const FINISHED = { onboarded: true, onboardingV1Done: true } as const

/**
 * How the introduction was left (T-PD-25 §4): `learn` is the last screen's primary button, "Start with Learn"; `look`
 * is its secondary, "Look around"; `skip` is Skip, on any screen.
 */
export type Finish = 'learn' | 'look' | 'skip'

/** Play, on its Learn view. */
export const LEARN_ROUTE = { params: { view: 'learn' }, pathname: '/play' } as const

/** Where each way of leaving opens the app: "Start with Learn" on Play's Learn view, the other two on Discover. */
export function finishRoute(how: Finish): typeof LEARN_ROUTE | '/discover' {
  return how === 'learn' ? LEARN_ROUTE : '/discover'
}
