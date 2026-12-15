import '../global.css'

import * as SplashScreen from 'expo-splash-screen'
import { Stack } from 'expo-router/stack'
import { useEffect } from 'react'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { color } from '@/theme/tokens'
import { useAppFonts } from '@/theme/fonts'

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
        <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
        {/* T-PD-19: the mascot onboarding, before the tabs on first launch, and replayed from Profile. */}
        <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="index" />
      </Stack>
    </AppProviders>
  )
}
