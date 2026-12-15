import { BlurTargetView } from 'expo-blur'
import { Redirect } from 'expo-router'
import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs'
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useLocal } from '@/features/local/local-store'
import { NoticeSync } from '@/features/notifications/notice-sync'
import { entryRoute } from '@/features/onboarding/gate'
import { TourOverlay } from '@/features/tour/tour-overlay'
import { useTourStep } from '@/features/tour/tour-store'
import { color } from '@/theme/tokens'
import { useTabTransition } from '@/ui/motion'
import { PAGE_TOP } from '@/ui/stack-header'
import { BAR_LIFT, GlassTabBar, TabBarSpace, useKeyboardOpen } from '@/ui/tab-bar'
import { PROFILE_ROUTE, TAB_ITEMS } from '@/ui/tabs'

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

// T-PD-23: three tabs on the bar (Discover, Play, Trading diary; `ui/tabs.ts`). Profile is still a route of this
// navigator, so `/profile` and every link into it keep working, but it has no item on the bar: the green button at the
// top right of each tab's root opens it. `backBehavior="history"` makes back from Profile return to the tab it was
// opened from. Market chart, evidence, wallet tools and methodology are nested screens. The bar floats (T-PD-11,
// DESIGN.md §7.9): the screens run to the bottom edge and scroll under it, and `TabBarSpace` gives each screen the
// room it needs below its content.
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
  // T-PD-25: tabs cross-fade for 220 ms, ease out; not at all with reduce motion.
  const fade = useTabTransition()
  // T-PD-31: while the tour shows, screen readers get the callout only, not the app under it.
  const touring = useTourStep() !== null
  // T-PD-19: the mascot onboarding first, once (features/onboarding/gate.ts).
  if (entry !== '/discover') return <Redirect href={entry} />

  return (
    <TabBarSpace.Provider value={keyboard ? 0 : insets.bottom + BAR_LIFT + barH}>
      <View style={{ backgroundColor: color.paper, flex: 1 }}>
        {/* T-PD-31: the app under the tour is hidden from screen readers while a callout shows. */}
        <View accessibilityElementsHidden={touring} importantForAccessibility={touring ? 'no-hide-descendants' : 'auto'} style={{ flex: 1 }}>
        <BlurTargetView ref={target} style={{ flex: 1 }}>
          <Tabs
            backBehavior="history"
            screenOptions={{ ...fade, headerShown: false, sceneStyle: { backgroundColor: PAGE_TOP } }}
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
            {TAB_ITEMS.map((t) => (
              <Tabs.Screen key={t.name} name={t.name} options={{ tabBarAccessibilityLabel: t.title, title: t.title }} />
            ))}
            <Tabs.Screen name={PROFILE_ROUTE.name} options={{ title: PROFILE_ROUTE.title }} />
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
            items={TAB_ITEMS}
            onHeight={setBarH}
            state={state}
          />
        ) : null}
        </View>
        {/* T-PD-26: notifications from state the app has already fetched; renders nothing. */}
        <NoticeSync />
        {/* T-PD-31: the first-run tour, over everything, the tab bar included. */}
        <TourOverlay />
      </View>
    </TabBarSpace.Provider>
  )
}
