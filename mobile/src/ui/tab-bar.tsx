// The floating glass tab bar (T-PD-11). It is drawn outside the navigator, over the screens, so the screens scroll
// under it and Android can blur them (expo-blur's BlurView blurs a BlurTargetView that must not contain it).
import { BlurView } from 'expo-blur'
import { type ComponentRef, createContext, type RefObject, useContext, useEffect, useState } from 'react'
import { AccessibilityInfo, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { SvgXml } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { color, font, glass, motion, radius } from '@/theme/tokens'
import { TABS, type TabIconName } from '@/ui/icons.generated'
import { T } from '@/ui/text'

/** Distance from the bottom of the screen to the top of the bar; 0 while the keyboard is open (the bar hides). */
export const TabBarSpace = createContext(0)
export const useTabBarSpace = () => useContext(TabBarSpace)

/** The bar's gap above the gesture area or nav buttons, and its inset from the screen's sides. */
export const BAR_LIFT = 8
export const BAR_SIDE = 16

export type TabItem = { name: string; title: string; icon: 'discover' | 'play' | 'diary' | 'profile' }

/** One icon of the tab set: the outline form, or the filled one for the selected tab. */
export function TabIcon({
  name,
  filled,
  tone,
  size = 24,
}: {
  name: TabItem['icon']
  filled: boolean
  tone: string
  size?: number
}) {
  const key = (filled ? `${name}-fill` : name) as TabIconName
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }}>
      <SvgXml height={size} width={size} xml={TABS[key].replaceAll('currentColor', tone)} />
    </View>
  )
}

/** Blur only where it is real and wanted: not under reduce transparency or high-contrast text, not on old Android. */
function useGlass() {
  const [plain, setPlain] = useState(false)
  useEffect(() => {
    let live = true
    const check = async () => {
      const [reduce, contrast] = await Promise.all([
        AccessibilityInfo.isReduceTransparencyEnabled().catch(() => false),
        Platform.OS === 'android' ? AccessibilityInfo.isHighTextContrastEnabled().catch(() => false) : false,
      ])
      if (live) setPlain(reduce || contrast)
    }
    void check()
    const subs = [
      AccessibilityInfo.addEventListener('reduceTransparencyChanged', () => void check()),
      AccessibilityInfo.addEventListener('highTextContrastChanged', () => void check()),
    ]
    return () => {
      live = false
      subs.forEach((s) => s.remove())
    }
  }, [])
  const supported = Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 31)
  return supported && !plain
}

export function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setOpen(true))
    const b = Keyboard.addListener('keyboardDidHide', () => setOpen(false))
    return () => {
      a.remove()
      b.remove()
    }
  }, [])
  return open
}

function Tab({
  item,
  selected,
  onPress,
  onLongPress,
}: {
  item: TabItem
  selected: boolean
  onPress: () => void
  onLongPress: () => void
}) {
  const reduced = useReducedMotion()
  const on = useSharedValue(selected ? 1 : 0)
  useEffect(() => {
    on.value = reduced ? (selected ? 1 : 0) : withSpring(selected ? 1 : 0, motion.tabSpring)
  }, [on, reduced, selected])
  // The pill grows out from the icon and settles; it never moves the icon or the label.
  const pill = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scaleX: 0.55 + 0.45 * on.value }] }))
  return (
    <Pressable
      accessibilityLabel={item.title}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      android_ripple={{ borderless: true, color: color.brandTint, radius: 32 }}
      onLongPress={onLongPress}
      onPress={onPress}
      style={s.tab}
      testID={`tab-${item.name}`}
    >
      <View style={s.iconWrap}>
        <Animated.View style={[s.pill, pill]} />
        <TabIcon filled={selected} name={item.icon} tone={selected ? color.brand : color.muted} />
      </View>
      <T
        maxFontSizeMultiplier={1.4}
        numberOfLines={1}
        style={[s.label, { fontFamily: selected ? font.display : font.displayMedium }]}
        tone={selected ? color.ink : color.muted}
        variant="label"
      >
        {item.title}
      </T>
    </Pressable>
  )
}

type TabEvent = { type: 'tabPress' | 'tabLongPress'; target: string; canPreventDefault?: true }
type StateLike = { index: number; routes: { key: string; name: string }[] }

export function GlassTabBar({
  items,
  state,
  emit,
  go,
  blurTarget,
  onHeight,
}: {
  items: TabItem[]
  state: StateLike
  /** The navigator's own events, so a second tap on a tab still scrolls its screen to the top. */
  emit: (e: TabEvent) => { defaultPrevented?: boolean }
  go: (routeKey: string) => void
  blurTarget: RefObject<ComponentRef<typeof View> | null>
  onHeight: (h: number) => void
}) {
  const insets = useSafeAreaInsets()
  const blur = useGlass()
  const keyboard = useKeyboardOpen()
  if (keyboard) return null
  return (
    <View pointerEvents="box-none" style={[s.dock, { bottom: insets.bottom + BAR_LIFT }]}>
      <View
        accessibilityRole="tablist"
        onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
        style={[s.bar, { backgroundColor: blur ? 'transparent' : color.paper }]}
      >
        {blur ? (
          <>
            <BlurView
              blurMethod="dimezisBlurViewSdk31Plus"
              blurTarget={blurTarget}
              intensity={glass.blur}
              style={StyleSheet.absoluteFill}
              tint="light"
            />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glass.veil }]} />
          </>
        ) : null}
        <View pointerEvents="none" style={s.rim} />
        {state.routes.map((route, i) => {
          const item = items.find((t) => t.name === route.name)
          if (!item) return null
          const selected = state.index === i
          return (
            <Tab
              item={item}
              key={route.key}
              onLongPress={() => emit({ target: route.key, type: 'tabLongPress' })}
              onPress={() => {
                const event = emit({ canPreventDefault: true, target: route.key, type: 'tabPress' })
                if (!selected && !event.defaultPrevented) go(route.key)
              }}
              selected={selected}
            />
          )
        })}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  bar: {
    borderColor: glass.edge,
    borderRadius: radius.lg + 4,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: glass.shadow,
    flexDirection: 'row',
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  dock: { left: BAR_SIDE, position: 'absolute', right: BAR_SIDE },
  iconWrap: { alignItems: 'center', height: 32, justifyContent: 'center', width: 56 },
  label: { fontSize: 11.5, lineHeight: 15, marginTop: 2 },
  pill: { backgroundColor: color.brandTint, borderRadius: radius.full, height: 32, position: 'absolute', width: 56 },
  rim: {
    borderColor: glass.rim,
    borderRadius: radius.lg + 4,
    borderTopWidth: 1,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  tab: { alignItems: 'center', flex: 1, justifyContent: 'center', minHeight: 52, minWidth: 48 },
})
