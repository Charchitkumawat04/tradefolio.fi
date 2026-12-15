import { useLocalSearchParams } from 'expo-router'

import { PaperTradeDetail } from '@/features/paper/paper-screen'
import { Screen } from '@/ui/primitives'

// T-PD-26: one paper trade, opened from its card on the paper portfolio or from a notification.
export default function PaperTradeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <Screen>
      <PaperTradeDetail id={String(id ?? '')} />
    </Screen>
  )
}
