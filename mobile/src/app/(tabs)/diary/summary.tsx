import { useLocalSearchParams } from 'expo-router'

import { SummaryScreen } from '@/features/discipline/summary-screen'

const int = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : undefined)

export default function Summary() {
  const { journey, from } = useLocalSearchParams<{ journey?: string; from?: string }>()
  return <SummaryScreen from={int(from)} journey={int(journey)} />
}
