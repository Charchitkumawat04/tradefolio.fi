import { Stack } from 'expo-router/stack'

import { color } from '@/theme/tokens'

export default function PlayLayout() {
  return <Stack screenOptions={{ contentStyle: { backgroundColor: color.paper }, headerShown: false }} />
}
