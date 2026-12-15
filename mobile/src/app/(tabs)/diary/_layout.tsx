import { Stack } from 'expo-router/stack'

import { color } from '@/theme/tokens'
import { nestedHeader as header, TAB_STACK_SETTINGS } from '@/ui/stack-header'

export const unstable_settings = TAB_STACK_SETTINGS

// The Diary tab (T-PD-01, PLAN_DIARY.md (a)): the diary, My plan, one entry, the 20-trade summary, the coach (T-PD-28 B).
export default function DiaryLayout() {
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: color.paper }, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="plan" options={{ ...header, title: 'My plan' }} />
      <Stack.Screen name="entry/[id]" options={{ ...header, title: 'Diary entry' }} />
      <Stack.Screen name="summary" options={{ ...header, title: '20-trade summary' }} />
      <Stack.Screen name="journeys" options={{ ...header, title: 'Earlier journeys' }} />
      <Stack.Screen name="coach" options={{ ...header, title: 'Coach' }} />
      {__DEV__ ? <Stack.Screen name="check-preview" options={{ ...header, title: 'Check preview' }} /> : null}
    </Stack>
  )
}
