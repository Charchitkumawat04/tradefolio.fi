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
        sceneStyle: { backgroundColor: color.paper },
        tabBarActiveTintColor: color.ink,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: color.muted,
        tabBarLabelStyle: { fontFamily: font.sansMedium, fontSize: 12 },
        tabBarStyle: { backgroundColor: color.paper, borderTopColor: color.line, minHeight: 64, paddingTop: 6 },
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
