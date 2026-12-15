import { useLocalSearchParams } from 'expo-router'

import { JourneysScreen } from '@/features/discipline/journeys-screen'

export default function Journeys() {
  const { journey } = useLocalSearchParams<{ journey?: string }>()
  return <JourneysScreen journey={journey && /^\d+$/.test(journey) ? Number(journey) : undefined} />
}
