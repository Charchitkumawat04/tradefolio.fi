import { BlurTargetView } from 'expo-blur'
import { Redirect } from 'expo-router'
import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs'
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useLocal } from '@/features/local/local-store'
import { entryRoute } from '@/features/onboarding/gate'
import { color } from '@/theme/tokens'
import { BAR_LIFT, GlassTabBar, TabBarSpace, useKeyboardOpen, type TabItem } from '@/ui/tab-bar'

const TABS: TabItem[] = [
  { icon: 'discover', name: 'discover', title: 'Discover' },
  { icon: 'play', name: 'play', title: 'Play' },
  { icon: 'diary', name: 'diary', title: 'Diary' },
  { icon: 'profile', name: 'profile', title: 'Profile' },
]

type Api = Pick<BottomTabBarProps, 'emitter' | 'navigateToTab'>

/**
 * Hands the navigator's state to the bar drawn outside it, and keeps its press handlers current; renders nothing in
 * the navigator itself. Only a new state re-renders the layout, so the handlers' identities cannot loop it.
 */
function Bridge({
  state,
  emitter,
  navigateToTab,
  onApi,
  onState,
}: Pick<BottomTabBarProps, 'state'> &
  Api & { onApi: (a: Api) => void; onState: (s: BottomTabBarProps['state']) => void }) {
  useEffect(() => onApi({ emitter, navigateToTab }))
  useEffect(() => onState(state), [state, onState])
  return null
}

// Four tabs: Diary added for the discipline system (T-PD-01, PLAN_DIARY.md (a)). Market chart, evidence, wallet tools
// and methodology are nested screens. The bar is the floating glass bar of T-PD-11 (DESIGN.md §7.9): the screens run
// to the bottom edge and scroll under it, and `TabBarSpace` gives each screen the room it needs below its content.
export default function TabsLayout() {
  const local = useLocal()
  const entry = entryRoute(local)
  const insets = useSafeAreaInsets()
  const target = useRef<ComponentRef<typeof View>>(null)
  const api = useRef<Api | null>(null)
  const keepApi = useCallback((a: Api) => {
    api.current = a
  }, [])
  const [state, setState] = useState<BottomTabBarProps['state'] | null>(null)
  const [barH, setBarH] = useState(64)
  const keyboard = useKeyboardOpen()
  // T-PD-19: the mascot onboarding first, once (features/onboarding/gate.ts).
  if (entry !== '/discover') return <Redirect href={entry} />

  return (
    <TabBarSpace.Provider value={keyboard ? 0 : insets.bottom + BAR_LIFT + barH}>
      <View style={{ backgroundColor: color.paper, flex: 1 }}>
        <BlurTargetView ref={target} style={{ flex: 1 }}>
          <Tabs
            screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.paper } }}
            tabBar={(p) => (
              <Bridge
                onApi={keepApi}
                emitter={p.emitter}
                navigateToTab={p.navigateToTab}
                onState={setState}
                state={p.state}
              />
            )}
          >
            {TABS.map((t) => (
              <Tabs.Screen key={t.name} name={t.name} options={{ tabBarAccessibilityLabel: t.title, title: t.title }} />
            ))}
          </Tabs>
        </BlurTargetView>
        {state ? (
          <GlassTabBar
            blurTarget={target}
            // The emitted event carries `defaultPrevented` at run time (react-navigation's EventArg); the type omits it.
            emit={(e) =>
              (api.current?.emitter.emit(e) as { defaultPrevented?: boolean } | undefined) ?? { defaultPrevented: true }
            }
            go={(key) => api.current?.navigateToTab(key)}
            items={TABS}
            onHeight={setBarH}
            state={state}
          />
        ) : null}
      </View>
    </TabBarSpace.Provider>
  )
}
