import { Stack } from 'expo-router/stack'

import { color, font } from '@/theme/tokens'

const header = {
  headerShadowVisible: false,
  headerShown: true,
  headerStyle: { backgroundColor: color.paper },
  headerTintColor: color.ink,
  headerTitleStyle: { color: color.ink, fontFamily: font.sansSemibold, fontSize: 16 },
} as const

export default function ProfileLayout() {
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: color.paper }, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="methodology" />
      <Stack.Screen name="futures" />
      <Stack.Screen name="licences" />
      <Stack.Screen name="roadmap" />
      <Stack.Screen name="activity" options={{ ...header, title: 'Activity' }} />
      {/* Development only (see features/profile/profile-routes.ts); the route files also redirect in release. */}
      {__DEV__ ? <Stack.Screen name="wallet-actions" options={{ ...header, title: 'Wallet actions' }} /> : null}
      {__DEV__ ? <Stack.Screen name="cluster" options={{ ...header, title: 'Network' }} /> : null}
    </Stack>
  )
}
