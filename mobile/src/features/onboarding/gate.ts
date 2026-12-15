// T-PD-19: where the app opens. The mascot onboarding (/welcome) comes first until it is finished on this device; it
// replaces the earlier onboarding, which only a store with the new flag set and the old one unset still reaches. Pure.

export type EntryRoute = '/welcome' | '/onboarding' | '/discover'

export function entryRoute(s: { onboarded: boolean; onboardingV1Done: boolean }): EntryRoute {
  if (!s.onboardingV1Done) return '/welcome'
  if (!s.onboarded) return '/onboarding'
  return '/discover'
}

/** What Start and Skip write to the device store. */
export const FINISHED = { onboarded: true, onboardingV1Done: true } as const
