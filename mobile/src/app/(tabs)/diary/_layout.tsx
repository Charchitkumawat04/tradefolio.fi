import { Stack } from 'expo-router/stack'

import { color } from '@/theme/tokens'
import { nestedHeader as header } from '@/ui/stack-header'

// The Diary tab (T-PD-01, PLAN_DIARY.md (a)): the diary, My plan, one entry, the 20-trade summary.
export default function DiaryLayout() {
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: color.paper }, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="plan" options={{ ...header, title: 'My plan' }} />
      <Stack.Screen name="entry/[id]" options={{ ...header, title: 'Diary entry' }} />
      <Stack.Screen name="summary" options={{ ...header, title: 'Last 20 trades' }} />
      {__DEV__ ? <Stack.Screen name="check-preview" options={{ ...header, title: 'Check preview' }} /> : null}
    </Stack>
  )
}
