import { useLocalSearchParams } from 'expo-router'

import { ParadoxScreen } from '@/features/onboarding/paradox-screen'

// T-PD-19: the mascot onboarding, the eight paradoxes. `?replay=1` when opened again from Profile.
export default function Welcome() {
  const { replay } = useLocalSearchParams<{ replay?: string }>()
  return <ParadoxScreen replay={replay === '1'} />
}
