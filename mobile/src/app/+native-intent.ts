import { routeForSystemPath } from '@/features/core/data-access/deep-link'

// Expo Router calls this for every URL the system hands the app (cold start and while running), before it picks a route.
// This is the one place outside links are allowlisted (review A10): the swap link is rebuilt from validated parameters,
// a normal launch is left alone, and any other path goes to Discover instead of its default route.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return routeForSystemPath(path, __DEV__)
}
