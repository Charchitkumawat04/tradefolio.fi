import { Stack } from 'expo-router/stack'

import { useStackTransition } from '@/ui/motion'
import { nestedHeader, PAGE_TOP, TAB_STACK_SETTINGS } from '@/ui/stack-header'

export const unstable_settings = TAB_STACK_SETTINGS

// Discover's root draws its own top app bar; nested screens use the native stack header (DESIGN.md §7.8).
export default function DiscoverLayout() {
  // T-PD-25: a pushed screen moves in for 220 ms; not at all with reduce motion.
  const move = useStackTransition()
  return (
    <Stack screenOptions={{ ...move, contentStyle: { backgroundColor: PAGE_TOP }, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="market/[id]" options={{ ...nestedHeader, title: 'Chart' }} />
      <Stack.Screen name="signal/[id]" options={{ ...nestedHeader, title: 'Signal' }} />
      <Stack.Screen name="swap" options={{ ...nestedHeader, title: 'Swap' }} />
    </Stack>
  )
}
