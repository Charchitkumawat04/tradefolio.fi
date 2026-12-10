import { Redirect } from 'expo-router'
import type { ReactNode } from 'react'

/**
 * Wraps a screen that only exists for development (template wallet tools, RPC settings). In any other build the route
 * redirects to Profile and the wrapped screen is never rendered, so its hooks never run. The policy lives in
 * profile-routes.ts; a test fails if a route that is not release-visible is not wrapped in this.
 */
export function DevOnly({ children }: { children: ReactNode }) {
  return __DEV__ ? <>{children}</> : <Redirect href="/profile" />
}
