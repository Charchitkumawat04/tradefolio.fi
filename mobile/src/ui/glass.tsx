// T-PD-25: glass, for the navigation pill, sticky headers, pinned footers and bottom sheets. One component, three
// renderings, chosen by what the device can do:
//   blur   a real blur of the content behind (expo-blur) under a white veil, when a `blurTarget` is given and the
//          system allows it;
//   veil   a translucent white fill with a hairline highlight, when there is nothing to blur from (no target) or the
//          platform cannot blur;
//   solid  plain `paper`, when "reduce transparency" (or Android's high-contrast text) is on.
// Text on glass is `ink` (or `onBrand` on a brand fill). `muted` is not used on glass: over dark content it drops
// under 4.5 : 1.
import { BlurView } from 'expo-blur'
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useState,
} from 'react'
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'

import { color, glass } from '@/theme/tokens'

export type GlassMode = 'blur' | 'veil' | 'solid'

/** The text colour that keeps 4.5 : 1 on every rendering of glass, whatever scrolls under it. */
export const GLASS_TEXT = color.ink

/** Which rendering to use. Pure, so the rule is tested without a device. */
export function glassMode(o: { reduceTransparency: boolean; canBlur: boolean; hasTarget: boolean }): GlassMode {
  if (o.reduceTransparency) return 'solid'
  return o.canBlur && o.hasTarget ? 'blur' : 'veil'
}

/** True when the user asked for less transparency: iOS "reduce transparency", Android "high-contrast text". */
export function useReduceTransparency() {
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
  return plain
}

/**
 * The blur target of the screen a glass surface floats over. `Screen` provides it to its floating header and its
 * pinned footer, and clears it for the scrolling content: a blur view must never sit inside the view it blurs.
 */
export const GlassTarget = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null)

/** Real blur exists on iOS and on Android 12 and later. */
export const CAN_BLUR = Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 31)

/** Blur only where it is real and wanted (the tab bar's rule since T-PD-11). */
export function useGlass() {
  const plain = useReduceTransparency()
  return CAN_BLUR && !plain
}

/**
 * A glass surface. Give it the `blurTarget` (a ref to the `BlurTargetView` that holds the content behind it, and that
 * must not contain this surface) to get a real blur; without one it is the translucent veil. Lay out and round it with
 * `style` (a radius needs `overflow: 'hidden'`, which this sets). `edge` draws the hairline and the lit top rim.
 */
export function GlassSurface({
  children,
  style,
  blurTarget,
  edge = true,
  onLayout,
  accessibilityRole,
}: {
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  blurTarget?: RefObject<ComponentRef<typeof View> | null>
  edge?: boolean
  onLayout?: ComponentProps<typeof View>['onLayout']
  accessibilityRole?: ComponentProps<typeof View>['accessibilityRole']
}) {
  const fromScreen = useContext(GlassTarget)
  const target = blurTarget ?? fromScreen ?? undefined
  const plain = useReduceTransparency()
  const mode = glassMode({ canBlur: CAN_BLUR, hasTarget: !!target, reduceTransparency: plain })
  const radius = StyleSheet.flatten(style)?.borderRadius
  return (
    <View
      accessibilityRole={accessibilityRole}
      onLayout={onLayout}
      style={[
        { overflow: 'hidden' },
        edge ? { borderColor: glass.edge, borderWidth: StyleSheet.hairlineWidth } : null,
        { backgroundColor: mode === 'solid' ? color.paper : mode === 'veil' ? glass.fill : 'transparent' },
        style,
      ]}
    >
      {mode === 'blur' ? (
        <>
          <BlurView
            blurMethod="dimezisBlurViewSdk31Plus"
            blurTarget={target}
            intensity={glass.blur}
            style={StyleSheet.absoluteFill}
            tint="light"
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glass.veil }]} />
        </>
      ) : null}
      {edge ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderColor: glass.rim, borderRadius: radius, borderTopWidth: 1 }]}
        />
      ) : null}
      {children}
    </View>
  )
}
