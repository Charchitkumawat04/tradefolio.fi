// T-PD-19: where the app opens. The mascot onboarding (/welcome) comes first until it is finished on this device.
// T-PD-24: the earlier onboarding (/onboarding, with the history challenge) is removed, so `onboarded` no longer
// routes anywhere; Start and Skip still set it. Pure.

export type EntryRoute = '/welcome' | '/discover'

export function entryRoute(s: { onboarded: boolean; onboardingV1Done: boolean }): EntryRoute {
  return s.onboardingV1Done ? '/discover' : '/welcome'
}

/** What Start and Skip write to the device store. */
export const FINISHED = { onboarded: true, onboardingV1Done: true } as const
