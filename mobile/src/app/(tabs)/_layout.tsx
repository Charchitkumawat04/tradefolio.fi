import Feather from '@expo/vector-icons/Feather'
import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'

import { useLocal } from '@/features/local/local-store'
import { color, font } from '@/theme/tokens'

// Exactly three tabs (V4 §9 decision 7). Market chart, evidence, wallet tools and methodology are nested screens.
export default function TabsLayout() {
  const { onboarded } = useLocal()
  if (!onboarded) return <Redirect href="/onboarding" />

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: color.white },
        tabBarActiveTintColor: color.brand,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: color.inkMuted,
        tabBarLabelStyle: { fontFamily: font.bodyMedium, fontSize: 11.5 },
        tabBarStyle: { backgroundColor: color.white, borderTopColor: color.hairline, minHeight: 64, paddingTop: 6 },
      }}
    >
      <Tabs.Screen
        name="discover"
        options={{ tabBarIcon: ({ color: c }) => <Feather color={c as string} name="compass" size={22} />, tabBarAccessibilityLabel: 'Discover', title: 'Discover' }}
      />
      <Tabs.Screen
        name="play"
        options={{ tabBarIcon: ({ color: c }) => <Feather color={c as string} name="play-circle" size={22} />, tabBarAccessibilityLabel: 'Play', title: 'Play' }}
      />
      <Tabs.Screen
        name="profile"
        options={{ tabBarIcon: ({ color: c }) => <Feather color={c as string} name="user" size={22} />, tabBarAccessibilityLabel: 'Profile', title: 'Profile' }}
      />
    </Tabs>
  )
}
