// The floating tab bar (T-PD-11, reshaped by T-PD-23). It is drawn outside the navigator, over the screens, so the
// screens scroll under it and Android can blur them (expo-blur's BlurView blurs a BlurTargetView that must not contain
// it). T-PD-23: a white pill in the middle of the screen with three tabs. An inactive tab is its icon alone; the active
// one grows into a filled green pill with the icon and its name side by side.
import { BlurView } from 'expo-blur'
import { type ComponentRef, createContext, type RefObject, useContext, useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { SvgXml } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { color, font, glass, radius } from '@/theme/tokens'
import { TABS, type TabIconName } from '@/ui/icons.generated'
import {
  expandedWidth,
  guessLabelWidth,
  LABEL_LEFT,
  LABEL_MAX_SCALE,
  maxExpanded,
  PILL,
  pillWidth,
  type TabItem,
} from '@/ui/tabs'
import { T } from '@/ui/text'

export type { TabItem } from '@/ui/tabs'

/** Distance from the bottom of the screen to the top of the bar; 0 while the keyboard is open (the bar hides). */
export const TabBarSpace = createContext(0)
export const useTabBarSpace = () => useContext(TabBarSpace)

/** The bar's gap above the gesture area or nav buttons, and its inset from the screen's sides. */
export const BAR_LIFT = 8
export const BAR_SIDE = 16
/** Inside the bar: the space around the tabs and between them. */
const BAR_PAD = 6
const TAB_GAP = 4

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

/**
 * One tab. Inactive: the outline icon in `muted`, 52 by 48 dp. Active: a filled `brand` pill with the filled icon and
 * the name in `onBrand`. The change animates the pill's width and the label's opacity for 220 ms, ease out; with
 * reduced motion it switches at once. The accessible name is always the full name, also while the label is hidden.
 */
function Tab({
  item,
  selected,
  wide,
  onPress,
  onLongPress,
}: {
  item: TabItem
  selected: boolean
  /** The pill's width when active, from the measured label. */
  wide: number
  onPress: () => void
  onLongPress: () => void
}) {
  const reduced = useReducedMotion()
  const on = useSharedValue(selected ? 1 : 0)
  useEffect(() => {
    const to = selected ? 1 : 0
    on.value = reduced ? to : withTiming(to, { duration: PILL.ms, easing: Easing.out(Easing.cubic) })
  }, [on, reduced, selected])
  const box = useAnimatedStyle(() => ({ width: pillWidth(on.value, wide) }))
  const fill = useAnimatedStyle(() => ({ opacity: on.value }))
  const active = useAnimatedStyle(() => ({ opacity: on.value }))
  const idle = useAnimatedStyle(() => ({ opacity: 1 - on.value }))
  const label = useAnimatedStyle(() => ({ opacity: on.value }))
  return (
    <Pressable
      accessibilityLabel={item.title}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      android_ripple={{ borderless: true, color: color.brandTint, radius: 30 }}
      onLongPress={onLongPress}
      onPress={onPress}
      style={s.tab}
      testID={`tab-${item.name}`}
    >
      <Animated.View style={[s.box, box]}>
        <Animated.View style={[s.fill, fill]} />
        {/* Two icons cross-fade, so the white one never shows before its green pill does. */}
        <Animated.View style={[s.icon, idle]}>
          <TabIcon filled={false} name={item.icon} tone={color.muted} />
        </Animated.View>
        <Animated.View style={[s.icon, active]}>
          <TabIcon filled name={item.icon} tone={color.onBrand} />
        </Animated.View>
        <Animated.View style={[s.labelWrap, { width: Math.max(0, wide - LABEL_LEFT - PILL.endPad) }, label]}>
          <T maxFontSizeMultiplier={LABEL_MAX_SCALE} numberOfLines={1} style={s.label} tone={color.onBrand}>
            {item.title}
          </T>
        </Animated.View>
      </Animated.View>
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
  items: readonly TabItem[]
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
  const { width } = useWindowDimensions()
  // Each label's own width, measured once off screen, so the active pill is exactly as wide as its name.
  const [labelW, setLabelW] = useState<Record<string, number>>({})
  if (keyboard) return null
  const shown = state.routes.filter((r) => items.some((t) => t.name === r.name)).length
  const max = maxExpanded(width - 2 * BAR_SIDE - 2 * BAR_PAD, shown, TAB_GAP)
  return (
    <View pointerEvents="box-none" style={[s.dock, { bottom: insets.bottom + BAR_LIFT }]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={s.measure}
      >
        {items.map((t) => (
          <T
            key={t.name}
            maxFontSizeMultiplier={LABEL_MAX_SCALE}
            numberOfLines={1}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width
              setLabelW((old) => (Math.abs((old[t.name] ?? 0) - w) < 0.5 ? old : { ...old, [t.name]: w }))
            }}
            style={s.label}
          >
            {t.title}
          </T>
        ))}
      </View>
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
          // A route with no item (Profile) is in the navigator and not on the bar; on it, no tab is selected.
          const item = items.find((t) => t.name === route.name)
          if (!item) return null
          const selected = state.index === i
          return (
            <Tab
              item={item}
              key={route.key}
              wide={expandedWidth(labelW[item.name] ?? guessLabelWidth(item.title), max)}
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
    alignSelf: 'center',
    borderColor: glass.edge,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: glass.shadow,
    flexDirection: 'row',
    gap: TAB_GAP,
    overflow: 'hidden',
    padding: BAR_PAD,
  },
  box: { borderRadius: radius.full, height: PILL.height, overflow: 'hidden' },
  dock: { left: BAR_SIDE, position: 'absolute', right: BAR_SIDE },
  fill: {
    backgroundColor: color.brand,
    borderRadius: radius.full,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  icon: { left: PILL.iconLeft, position: 'absolute', top: (PILL.height - PILL.icon) / 2 },
  label: { flexShrink: 0, fontFamily: font.sansSemibold, fontSize: 15, lineHeight: 20 },
  labelWrap: { height: PILL.height, justifyContent: 'center', left: LABEL_LEFT, position: 'absolute' },
  // Off screen and unseen: only here so each label reports its natural width.
  measure: { flexDirection: 'row', left: 0, opacity: 0, position: 'absolute', top: 0 },
  rim: {
    borderColor: glass.rim,
    borderRadius: radius.full,
    borderTopWidth: 1,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  tab: { alignItems: 'center', justifyContent: 'center', minHeight: PILL.height, minWidth: 48 },
})
