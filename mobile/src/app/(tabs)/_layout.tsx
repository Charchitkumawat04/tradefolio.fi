import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'

import { useLocal } from '@/features/local/local-store'
import { color, font } from '@/theme/tokens'
import { Icon } from '@/ui/primitives'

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
        options={{ tabBarIcon: ({ color: c }) => <Icon name="compass" size={22} tone={c as string} />, tabBarAccessibilityLabel: 'Discover', title: 'Discover' }}
      />
      <Tabs.Screen
        name="play"
        options={{ tabBarIcon: ({ color: c }) => <Icon name="circle-play" size={22} tone={c as string} />, tabBarAccessibilityLabel: 'Play', title: 'Play' }}
      />
      <Tabs.Screen
        name="profile"
        options={{ tabBarIcon: ({ color: c }) => <Icon name="user" size={22} tone={c as string} />, tabBarAccessibilityLabel: 'Profile', title: 'Profile' }}
      />
    </Tabs>
  )
}
