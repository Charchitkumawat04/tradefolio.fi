import { Stack } from 'expo-router/stack'

import { useStackTransition } from '@/ui/motion'
import { nestedHeader as header, PAGE_TOP, TAB_STACK_SETTINGS } from '@/ui/stack-header'

export const unstable_settings = TAB_STACK_SETTINGS

// The Diary tab (T-PD-01, PLAN_DIARY.md (a)): the diary, My plan, one entry, the 20-trade summary, the coach (T-PD-28 B).
export default function DiaryLayout() {
  // T-PD-25: a pushed screen moves in for 220 ms; not at all with reduce motion.
  const move = useStackTransition()
  return (
    <Stack screenOptions={{ ...move, contentStyle: { backgroundColor: PAGE_TOP }, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="plan" options={{ ...header, title: 'My plan' }} />
      <Stack.Screen name="entry/[id]" options={{ ...header, title: 'Diary entry' }} />
      <Stack.Screen name="summary" options={{ ...header, title: '20-trade summary' }} />
      <Stack.Screen name="journeys" options={{ ...header, title: 'Earlier journeys' }} />
      <Stack.Screen name="coach" options={{ ...header, title: 'AI Coach' }} />
      {__DEV__ ? <Stack.Screen name="check-preview" options={{ ...header, title: 'Check preview' }} /> : null}
    </Stack>
  )
}
