import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Ellipse, Path } from 'react-native-svg'

import {
  armShapes,
  BADGE,
  BODY,
  CAPE,
  CONFETTI,
  CONFETTI_RISE,
  faceShapes,
  type FolioMood,
  HEAD,
  LEAF,
  MOODS,
  PIVOT,
  type Shape,
  TONE,
  VIEW,
  WAVE_DEG,
} from './folio-art'

// T-PD-20: Folio, drawn in code so the face and body can move. The drawing is folio-art.ts; this file only stacks its
// layers and moves them. Every moving part is its own native view, and only transforms and opacity are animated, on the
// UI thread. With reduced motion nothing loops and a mood changes at once.

export type { FolioMood } from './folio-art'
export const FOLIO_STAGE = TONE.stage

const FACE_FADE = 160
const SQUASH = 240
const POSE = 240
const sine = Easing.inOut(Easing.sin)

function Shapes({ shapes, size }: { shapes: readonly Shape[]; size: number }) {
  return (
    <Svg height={size} viewBox={`0 0 ${VIEW} ${VIEW}`} width={size}>
      {shapes.map((s, i) =>
        s.t === 'circle' ? (
          <Circle cx={s.cx} cy={s.cy} fill={s.fill} key={i} r={s.r} />
        ) : s.t === 'ellipse' ? (
          <Ellipse cx={s.cx} cy={s.cy} fill={s.fill} key={i} rx={s.rx} ry={s.ry} />
        ) : (
          <Path
            d={s.d}
            fill={s.fill ?? 'none'}
            key={i}
            stroke={s.stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={s.stroke ? s.sw : undefined}
          />
        ),
      )}
    </Svg>
  )
}

/** One mood's eyes (their own view, so they can blink and look down) and the rest of its face. */
function Face({
  mood,
  size,
  opacity,
  blink,
  look,
}: {
  mood: FolioMood
  size: number
  opacity: SharedValue<number>
  blink: SharedValue<number>
  look: SharedValue<number>
}) {
  const k = size / VIEW
  const face = faceShapes(mood)
  const whole = useAnimatedStyle(() => ({ opacity: opacity.value }))
  const eyes = useAnimatedStyle(() => ({ transform: [{ translateY: look.value }, { scaleY: blink.value }] }))
  return (
    <Animated.View style={[StyleSheet.absoluteFill, whole]}>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [PIVOT.eyes.x * k, PIVOT.eyes.y * k, 0] }, eyes]}>
        <Shapes shapes={face.eyes} size={size} />
      </Animated.View>
      <View style={StyleSheet.absoluteFill}>
        <Shapes shapes={face.rest} size={size} />
      </View>
    </Animated.View>
  )
}

function Dot({ at, rise, size }: { at: number; rise: SharedValue<number>; size: number }) {
  const k = size / VIEW
  const c = CONFETTI[at]
  // Each dot runs a third of the loop behind the one before it.
  const offset = at / CONFETTI.length
  const rises = CONFETTI_RISE * k
  const style = useAnimatedStyle(() => {
    const t = (rise.value + offset) % 1
    return { opacity: t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8, transform: [{ translateY: -rises * t }] }
  })
  return (
    <Animated.View
      style={[
        {
          backgroundColor: c.fill,
          borderRadius: c.r * k,
          height: 2 * c.r * k,
          left: (c.x - c.r) * k,
          position: 'absolute',
          top: (c.y - c.r) * k,
          width: 2 * c.r * k,
        },
        style,
      ]}
    />
  )
}

/**
 * Folio in one of eight moods. `size` is 96 beside a question and 240 on the welcome and the end. `lookDown` turns the
 * eyes toward the choices. Decorative: hidden from screen readers (the speech bubble carries the words).
 */
export function Folio({ mood, size, lookDown = false }: { mood: FolioMood; size: number; lookDown?: boolean }) {
  const reduced = useReducedMotion()
  const k = size / VIEW
  const spec = MOODS[mood]

  // Two face slots take turns. A new mood is put into the slot that is hidden at that moment, and the two then swap
  // opacity, so the new face never shows before its fade starts. Set while rendering when the mood changes.
  const [faces, setFaces] = useState<{ a: FolioMood; b: FolioMood | null; top: 'a' | 'b' }>({ a: mood, b: null, top: 'a' })
  if (faces[faces.top] !== mood) {
    setFaces(faces.top === 'a' ? { a: faces.a, b: mood, top: 'b' } : { a: mood, b: faces.b, top: 'a' })
  }

  const faceA = useSharedValue(1)
  const faceB = useSharedValue(0)
  const bob = useSharedValue(0)
  const squashY = useSharedValue(1)
  const squashX = useSharedValue(1)
  const breath = useSharedValue(1)
  const tilt = useSharedValue(spec.tilt)
  const armL = useSharedValue(spec.armL.deg)
  const armR = useSharedValue(spec.armR.deg)
  const wave = useSharedValue(0)
  const leafTurn = useSharedValue(0)
  const leafPop = useSharedValue(0)
  const shine = useSharedValue(0)
  const confetti = useSharedValue(0)
  const blink = useSharedValue(1)
  const look = useSharedValue(0)

  // Always on: a gentle bob, 4 dp over 1.6 s.
  useEffect(() => {
    cancelAnimation(bob)
    if (reduced) {
      bob.value = 0
      return
    }
    bob.value = 2
    bob.value = withRepeat(withTiming(-2, { duration: 800, easing: sine }), -1, true)
    return () => cancelAnimation(bob)
  }, [bob, reduced])

  // The face cross-fades in 160 ms; at once with reduced motion.
  const top = faces.top
  useEffect(() => {
    const a = top === 'a' ? 1 : 0
    faceA.value = reduced ? a : withTiming(a, { duration: FACE_FADE })
    faceB.value = reduced ? 1 - a : withTiming(1 - a, { duration: FACE_FADE })
  }, [faceA, faceB, reduced, top])

  // A change of mood: the body gives one squash and stretch, and the limbs take the new pose.
  useEffect(() => {
    const m = MOODS[mood]
    for (const v of [wave, leafTurn, leafPop, shine, confetti, breath]) cancelAnimation(v)
    if (reduced) {
      squashX.value = 1
      squashY.value = 1
      tilt.value = m.tilt
      armL.value = m.armL.deg
      armR.value = m.armR.deg
      wave.value = 0
      leafTurn.value = 0
      leafPop.value = 0
      shine.value = 0
      breath.value = 1
      confetti.value = 0.45 // dots shown part-way, still
      return
    }
    squashY.value = withSequence(
      withTiming(0.96, { duration: SQUASH * 0.3 }),
      withTiming(1.03, { duration: SQUASH * 0.35 }),
      withTiming(1, { duration: SQUASH * 0.35 }),
    )
    squashX.value = withSequence(
      withTiming(1.03, { duration: SQUASH * 0.3 }),
      withTiming(0.98, { duration: SQUASH * 0.35 }),
      withTiming(1, { duration: SQUASH * 0.35 }),
    )
    const pose = { duration: POSE, easing: Easing.out(Easing.cubic) }
    tilt.value = withTiming(m.tilt, pose)
    armL.value = withTiming(m.armL.deg, pose)
    armR.value = withTiming(m.armR.deg, pose)

    wave.value =
      mood === 'hello'
        ? withDelay(POSE, withRepeat(withSequence(withTiming(WAVE_DEG, { duration: 380, easing: sine }), withTiming(-WAVE_DEG, { duration: 380, easing: sine })), -1, false))
        : withTiming(0, { duration: 120 })
    leafTurn.value =
      mood === 'thinking'
        ? withRepeat(withSequence(withTiming(7, { duration: 1400, easing: sine }), withTiming(-7, { duration: 1400, easing: sine })), -1, false)
        : withTiming(0, { duration: 200 })
    leafPop.value =
      mood === 'surprised'
        ? withSequence(withTiming(1, { duration: 140, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 260, easing: sine }))
        : 0
    shine.value = mood === 'proud' ? withDelay(260, withSequence(withTiming(1, { duration: 220 }), withTiming(0, { duration: 420 }))) : 0
    breath.value =
      mood === 'calm' ? withRepeat(withTiming(1.02, { duration: 1800, easing: sine }), -1, true) : withTiming(1, { duration: 200 })
    confetti.value = 0
    if (mood === 'cheer') confetti.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.linear }), -1, false)
  }, [armL, armR, breath, confetti, leafPop, leafTurn, mood, reduced, shine, squashX, squashY, tilt, wave])

  // Open-eyed moods blink every 3 to 5 seconds.
  useEffect(() => {
    blink.value = 1
    if (reduced || !MOODS[mood].blinks) return
    let timer: ReturnType<typeof setTimeout>
    const again = () => {
      timer = setTimeout(
        () => {
          blink.value = withSequence(withTiming(0.1, { duration: 70 }), withTiming(1, { duration: 90 }))
          again()
        },
        3000 + Math.random() * 2000,
      )
    }
    again()
    return () => clearTimeout(timer)
  }, [blink, mood, reduced])

  useEffect(() => {
    look.value = reduced ? (lookDown ? 2 : 0) : withTiming(lookDown ? 2 : 0, { duration: 140 })
  }, [look, lookDown, reduced])

  const whole = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }, { scaleX: squashX.value * breath.value }, { scaleY: squashY.value * breath.value }],
  }))
  const head = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }))
  const leaf = useAnimatedStyle(() => ({
    transform: [{ translateY: -7 * k * leafPop.value }, { rotate: `${leafTurn.value}deg` }, { scale: 1 + 0.18 * leafPop.value }],
  }))
  const left = useAnimatedStyle(() => ({ transform: [{ rotate: `${armL.value}deg` }] }))
  const right = useAnimatedStyle(() => ({ transform: [{ rotate: `${armR.value + wave.value}deg` }] }))
  const glint = useAnimatedStyle(() => ({ opacity: 0.75 * shine.value, transform: [{ scale: 0.5 + 0.9 * shine.value }] }))

  const origin = (p: { x: number; y: number }) => ({ transformOrigin: [p.x * k, p.y * k, 0] })
  const fill = StyleSheet.absoluteFill
  const glintSize = 12 * k

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ height: size, width: size }}
    >
      <Animated.View style={[fill, origin(PIVOT.feet), whole]}>
        <View style={fill}>
          <Shapes shapes={CAPE} size={size} />
        </View>
        <View style={fill}>
          <Shapes shapes={BODY} size={size} />
        </View>
        <Animated.View style={[fill, origin(PIVOT.neck), head]}>
          <Animated.View style={[fill, origin(PIVOT.leaf), leaf]}>
            <Shapes shapes={LEAF} size={size} />
          </Animated.View>
          <View style={fill}>
            <Shapes shapes={HEAD} size={size} />
          </View>
          <Face blink={blink} look={look} mood={faces.a} opacity={faceA} size={size} />
          {faces.b ? <Face blink={blink} look={look} mood={faces.b} opacity={faceB} size={size} /> : null}
        </Animated.View>
        <View style={fill}>
          <Shapes shapes={BADGE} size={size} />
        </View>
        <Animated.View
          style={[
            {
              backgroundColor: TONE.white,
              borderRadius: glintSize / 2,
              height: glintSize,
              left: (PIVOT.badge.x - 9) * k - glintSize / 2,
              position: 'absolute',
              top: (PIVOT.badge.y - 9) * k - glintSize / 2,
              width: glintSize,
            },
            glint,
          ]}
        />
        <Animated.View style={[fill, origin(PIVOT.armL), left]}>
          <Shapes shapes={armShapes('L', spec.armL.art)} size={size} />
        </Animated.View>
        <Animated.View style={[fill, origin(PIVOT.armR), right]}>
          <Shapes shapes={armShapes('R', spec.armR.art)} size={size} />
        </Animated.View>
        {mood === 'cheer' ? CONFETTI.map((_, i) => <Dot at={i} key={i} rise={confetti} size={size} />) : null}
      </Animated.View>
    </View>
  )
}
