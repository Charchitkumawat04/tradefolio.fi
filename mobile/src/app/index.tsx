import { Redirect } from 'expo-router'

import { useLocal } from '@/features/local/local-store'

export default function Index() {
  const { onboarded } = useLocal()
  return <Redirect href={onboarded ? '/discover' : '/onboarding'} />
}
