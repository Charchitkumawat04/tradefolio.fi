import { Stack } from 'expo-router/stack'

import { color } from '@/theme/tokens'
import { nestedHeader as header } from '@/ui/stack-header'

export default function PlayLayout() {
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: color.paper }, headerShown: false }}>
      <Stack.Screen name="index" />
      {/* T-PD-04: the commitment for the next journey, opened from the kill switch in Profile (title set by the screen). */}
      <Stack.Screen name="journey-commit" options={{ ...header, title: 'Paper journey' }} />
      <Stack.Screen name="pay" options={{ ...header, title: 'Pay for 30 days' }} />
    </Stack>
  )
}
