import { useLocalSearchParams } from 'expo-router'

import { EntryScreen } from '@/features/discipline/entry-screen'

export default function DiaryEntry() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <EntryScreen id={id} />
}
