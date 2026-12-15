import { Redirect } from 'expo-router'

import { useLocal } from '@/features/local/local-store'
import { entryRoute } from '@/features/onboarding/gate'

// T-PD-19: the mascot onboarding first, once; then Discover (features/onboarding/gate.ts).
export default function Index() {
  const local = useLocal()
  return <Redirect href={entryRoute(local)} />
}
