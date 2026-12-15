import { Stack } from 'expo-router/stack'

import { color } from '@/theme/tokens'
import { nestedHeader, TAB_STACK_SETTINGS } from '@/ui/stack-header'

export const unstable_settings = TAB_STACK_SETTINGS

// Discover's root draws its own top app bar; nested screens use the native stack header (DESIGN.md §7.8).
export default function DiscoverLayout() {
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: color.paper }, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="market/[id]" options={{ ...nestedHeader, title: 'Chart' }} />
      <Stack.Screen name="signal/[id]" options={{ ...nestedHeader, title: 'Signal' }} />
      <Stack.Screen name="swap" options={{ ...nestedHeader, title: 'Swap' }} />
    </Stack>
  )
}
