import { Stack } from 'expo-router/stack'

import { useStackTransition } from '@/ui/motion'
import { nestedHeader as header, PAGE_TOP, TAB_STACK_SETTINGS } from '@/ui/stack-header'

export const unstable_settings = TAB_STACK_SETTINGS

export default function ProfileLayout() {
  // T-PD-25: a pushed screen moves in for 220 ms; not at all with reduce motion.
  const move = useStackTransition()
  return (
    <Stack screenOptions={{ ...move, contentStyle: { backgroundColor: PAGE_TOP }, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="methodology" options={{ ...header, title: 'How we test' }} />
      <Stack.Screen name="futures" options={{ ...header, title: 'Futures' }} />
      <Stack.Screen name="licences" options={{ ...header, title: 'Licences' }} />
      <Stack.Screen name="roadmap" options={{ ...header, title: 'Roadmap' }} />
      <Stack.Screen name="activity" options={{ ...header, title: 'Activity' }} />
      <Stack.Screen name="kill-switch" options={{ ...header, title: 'Kill switch' }} />
      <Stack.Screen name="plan-access" options={{ ...header, title: 'Plan and diary' }} />
      {/* Development only (see features/profile/profile-routes.ts); the route files also redirect in release. */}
      {__DEV__ ? <Stack.Screen name="wallet-actions" options={{ ...header, title: 'Wallet actions' }} /> : null}
      {__DEV__ ? <Stack.Screen name="cluster" options={{ ...header, title: 'Network' }} /> : null}
    </Stack>
  )
}
