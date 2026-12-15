import '../global.css'

import * as SplashScreen from 'expo-splash-screen'
import { Stack } from 'expo-router/stack'
import { useEffect } from 'react'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { color } from '@/theme/tokens'
import { useAppFonts } from '@/theme/fonts'
import { nestedHeader } from '@/ui/stack-header'

SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function Layout() {
  const [loaded, error] = useAppFonts()

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined)
  }, [loaded, error])

  // If a font fails to load the app still renders with system fallbacks rather than blocking.
  if (!loaded && !error) return null

  return (
    <AppProviders>
      <Stack screenOptions={{ contentStyle: { backgroundColor: color.paper }, headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* T-PD-19: the mascot onboarding, before the tabs on first launch, and replayed from Profile. */}
        <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="index" />
        {/* T-PD-26: in-app notifications, from the bell on each tab root. */}
        <Stack.Screen name="notifications" options={{ ...nestedHeader, title: 'Notifications' }} />
      </Stack>
    </AppProviders>
  )
}
