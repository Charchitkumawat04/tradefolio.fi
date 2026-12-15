import '../global.css'

import * as SplashScreen from 'expo-splash-screen'
import { Stack } from 'expo-router/stack'
import { useEffect } from 'react'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { color } from '@/theme/tokens'
import { useAppFonts } from '@/theme/fonts'
import { useStackTransition } from '@/ui/motion'

SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function Layout() {
  const [loaded, error] = useAppFonts()

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined)
  }, [loaded, error])

  // T-PD-25: screens change in 220 ms; not at all with reduce motion.
  const move = useStackTransition()

  // If a font fails to load the app still renders with system fallbacks rather than blocking.
  if (!loaded && !error) return null

  return (
    <AppProviders>
      <Stack screenOptions={{ ...move, contentStyle: { backgroundColor: color.paper }, headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* T-PD-19: the mascot onboarding, before the tabs on first launch, and replayed from Profile. */}
        <Stack.Screen
          name="welcome"
          options={{ animation: move.animation === 'none' ? 'none' : 'fade', gestureEnabled: false }}
        />
        <Stack.Screen name="index" />
      </Stack>
    </AppProviders>
  )
}
