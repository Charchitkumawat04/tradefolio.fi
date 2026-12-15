// T-PD-31 §2: the tour's overlay. A dimmed backdrop with the real control lit through a rounded hole, and one small
// card with an arrow pointing at it. Drawn over the whole tabs layout, the tab bar included. While it shows, the app
// under it takes no touches and is hidden from screen readers (app/(tabs)/_layout.tsx).
import { router } from 'expo-router'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated'
import Svg, { Path, Rect as SvgRect } from 'react-native-svg'

import { color, radius, shadow, space } from '@/theme/tokens'
import { InCard } from '@/ui/card'
import { Button } from '@/ui/primitives'
import { T } from '@/ui/text'
import { measureTargets } from '@/ui/tour-target'

import {
  backdropPath,
  holeFor,
  onScreen,
  placeCallout,
  type Rect,
  TOUR,
  TOUR_END_ROUTE,
  TOUR_SKIP,
  TOUR_STEPS,
  tourButton,
  tourCounter,
  tourSpoken,
} from './tour'
import { advanceTour, endTour, useTourStep } from './tour-store'

/** Ink at 55%: the page behind stays recognisable and the white card and the lit control stand out. */
const DIM = 'rgba(11,42,34,0.55)'
/** How long to look for a control after a tab change before showing the callout without an arrow. */
const LOOK = { everyMs: 60, tries: 30 } as const

/** Where the overlay itself starts in the window. */
function originOf(node: ComponentRef<typeof View> | null): Promise<{ x: number; y: number }> {
  return new Promise((resolve) => {
    if (!node) return resolve({ x: 0, y: 0 })
    node.measureInWindow((x, y) => resolve({ x, y }))
  })
}

export function TourOverlay() {
  const step = useTourStep()
  if (step === null) return null
  // A new callout is a new view: its position, its focus and its fade all start again.
  return <Callout index={step} key={step} />
}

function Callout({ index }: { index: number }) {
  const s = TOUR_STEPS[index]!
  // The overlay's own size and origin are what the drawing uses, so a window measured with or without the system
  // bars gives the same picture: a control's place is taken relative to the overlay, not to the window.
  const dims = useWindowDimensions()
  const [box, setBox] = useState<{ width: number; height: number } | null>(null)
  const width = box?.width ?? dims.width
  const height = box?.height ?? dims.height
  const win = { height, width }
  const frame = useRef<ComponentRef<typeof View> | null>(null)
  const reduced = useReducedMotion()
  const words = useRef<ComponentRef<typeof View> | null>(null)
  // `undefined` while looking for the control; `null` when it could not be found (the card is then centred).
  const [target, setTarget] = useState<Rect | null | undefined>(undefined)

  function leave() {
    endTour()
    router.navigate(TOUR_END_ROUTE)
  }
  function next() {
    const last = index === TOUR_STEPS.length - 1
    advanceTour()
    if (last) router.navigate(TOUR_END_ROUTE)
  }

  // Bring the control's tab to the front, then find the control. It is measured again until it is on screen.
  useEffect(() => {
    if (s.route) router.navigate(s.route)
    let alive = true
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      void Promise.all([measureTargets(s.target), originOf(frame.current)]).then(([found, o]) => {
        if (!alive) return
        const hit = found.map((r) => ({ ...r, x: r.x - o.x, y: r.y - o.y })).find((r) => onScreen(r, { height, width }))
        if (hit) return setTarget(hit)
        tries += 1
        if (tries >= LOOK.tries) return setTarget(null)
        timer = setTimeout(look, LOOK.everyMs)
      })
    }
    // After the tab change has been laid out.
    timer = setTimeout(look, s.route ? 120 : 0)
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
  }, [height, s.route, s.target, width])

  // Screen readers: focus moves to the callout, which reads its title, its text and "1 of 5".
  useEffect(() => {
    if (target === undefined || !words.current) return
    AccessibilityInfo.sendAccessibilityEvent(words.current, 'focus')
  }, [target])

  // Android back leaves the tour.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      endTour()
      router.navigate(TOUR_END_ROUTE)
      return true
    })
    return () => sub.remove()
  }, [])

  const hole = target ? holeFor(target, win) : null
  const place = hole ? placeCallout(hole, win) : null

  return (
    <View
      accessibilityViewIsModal
      collapsable={false}
      onLayout={(e) => setBox({ height: e.nativeEvent.layout.height, width: e.nativeEvent.layout.width })}
      ref={frame}
      style={StyleSheet.absoluteFill}
      testID="tour"
    >
      {/* The backdrop takes every touch, so nothing under the tour can be pressed by mistake. */}
      <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill}>
        <Svg height={win.height} width={win.width}>
          <Path d={backdropPath(win, hole)} fill={DIM} fillRule="evenodd" />
          {hole ? (
            <SvgRect
              fill="none"
              height={hole.height}
              rx={hole.radius}
              stroke={color.paper}
              strokeWidth={2}
              width={hole.width}
              x={hole.x}
              y={hole.y}
            />
          ) : null}
        </Svg>
      </Pressable>

      {target === undefined ? null : (
        <Animated.View
          // Reduce motion: the callout is simply there.
          entering={reduced ? undefined : FadeIn.duration(180)}
          style={
            place
              ? { bottom: place.bottom, left: place.left, position: 'absolute', top: place.top, width: place.width }
              : { left: TOUR.edge, position: 'absolute', right: TOUR.edge, top: win.height * 0.32 }
          }
        >
          {place ? (
            <View
              pointerEvents="none"
              style={[
                {
                  backgroundColor: color.paper,
                  height: 16,
                  left: place.arrowX - 8,
                  position: 'absolute',
                  transform: [{ rotate: '45deg' }],
                  width: 16,
                },
                place.side === 'above' ? { bottom: -7 } : { top: -7 },
              ]}
            />
          ) : null}
          <View
            style={{
              backgroundColor: color.paper,
              borderCurve: 'continuous',
              borderRadius: radius.lg,
              boxShadow: shadow.card,
              gap: space[3],
              padding: space[4],
            }}
          >
            <View accessibilityLabel={tourSpoken(index)} accessible ref={words} style={{ gap: space[1] }}>
              <T variant="meta">{tourCounter(index)}</T>
              <T accessibilityRole="header" variant="verdict">
                {s.title}
              </T>
              <T variant="body">{s.body}</T>
            </View>
            <InCard.Provider value>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2], justifyContent: 'space-between' }}>
                <Button label={TOUR_SKIP} onPress={leave} variant="text" />
                <Button label={tourButton(index)} onPress={next} style={{ minWidth: 112 }} />
              </View>
            </InCard.Provider>
          </View>
        </Animated.View>
      )}
    </View>
  )
}
