import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useLocal } from '@/features/local/local-store'
import { color, font } from '@/theme/tokens'
import { Icon, type IconName } from '@/ui/primitives'
import { T } from '@/ui/text'

const TABS: { name: string; title: string; icon: IconName }[] = [
  { icon: 'compass', name: 'discover', title: 'Discover' },
  { icon: 'circle-play', name: 'play', title: 'Play' },
  { icon: 'notebook-pen', name: 'diary', title: 'Diary' },
  { icon: 'user', name: 'profile', title: 'Profile' },
]

// Four tabs: Diary added for the discipline system (T-PD-01, PLAN_DIARY.md (a)); bottom navigation per DESIGN.md §7.9. Market chart, evidence, wallet tools
// and methodology are nested screens.
export default function TabsLayout() {
  const { onboarded } = useLocal()
  const insets = useSafeAreaInsets()
  if (!onboarded) return <Redirect href="/onboarding" />

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: color.paper },
        tabBarActiveTintColor: color.brand,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: color.muted,
        tabBarStyle: {
          backgroundColor: color.paper,
          borderTopColor: color.line,
          borderTopWidth: 1,
          elevation: 0,
          height: 64 + insets.bottom,
          paddingBottom: insets.bottom,
          paddingTop: 8,
        },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            tabBarAccessibilityLabel: t.title,
            tabBarIcon: ({ focused }) => (
              <Icon name={t.icon} size={24} stroke={focused ? 2.5 : 2} tone={focused ? color.brand : color.muted} />
            ),
            // Active: icon and label in `brand`, label 600 (SIMPLE_CHANGES.md §1.6). Active and inactive also differ in weight
            // and stroke, not in colour alone.
            tabBarLabel: ({ focused }) => (
              <T
                style={{ fontFamily: focused ? font.sansSemibold : font.sansMedium }}
                tone={focused ? color.brand : color.muted}
                variant="label"
              >
                {t.title}
              </T>
            ),
            title: t.title,
          }}
        />
      ))}
    </Tabs>
  )
}
