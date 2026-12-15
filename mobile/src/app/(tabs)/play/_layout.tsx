import { Stack } from 'expo-router/stack'

import { useStackTransition } from '@/ui/motion'
import { nestedHeader as header, PAGE_TOP, TAB_STACK_SETTINGS } from '@/ui/stack-header'

export const unstable_settings = TAB_STACK_SETTINGS

export default function PlayLayout() {
  // T-PD-25: a pushed screen moves in for 220 ms; not at all with reduce motion.
  const move = useStackTransition()
  return (
    <Stack screenOptions={{ ...move, contentStyle: { backgroundColor: PAGE_TOP }, headerShown: false }}>
      <Stack.Screen name="index" />
      {/* T-PD-04: the commitment for the next journey, opened from the kill switch in Profile (title set by the screen). */}
      <Stack.Screen name="journey-commit" options={{ ...header, title: 'Paper journey' }} />
      <Stack.Screen name="pay" options={{ ...header, title: 'Pay for 30 days' }} />
      {/* T-PD-16: a paper trade from the user's own idea. */}
      <Stack.Screen name="new-trade" options={{ ...header, title: 'New paper trade' }} />
      {/* T-PD-24: a Learn lesson; Previous and Next replace it, so back returns to Play. */}
      <Stack.Screen name="learn/[id]" options={{ ...header, title: 'Learn' }} />
      {/* T-PD-26: one paper trade, from its card or a notification. */}
      <Stack.Screen name="trade/[id]" options={{ ...header, title: 'Paper trade' }} />
    </Stack>
  )
}
