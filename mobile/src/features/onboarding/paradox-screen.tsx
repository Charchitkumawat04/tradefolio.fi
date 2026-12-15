import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { BackHandler, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import Animated, { FadeInUp, useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { setLocal } from '@/features/local/local-store'
import { color, radius, space } from '@/theme/tokens'
import { Button, Icon } from '@/ui/primitives'
import { MIN_TOUCH } from '@/ui/shared-sizes'
import { T } from '@/ui/text'

import { primaryButton, progressText, SKIP, SMALL_PRINT, type Step, STEPS, stepBubble, TOTAL_STEPS } from './copy'
import { Folio, FOLIO_STAGE } from './folio'
import { looksAtChoices, stepMood } from './folio-moods'
import { FINISHED } from './gate'

// T-PD-19: the first-run mascot onboarding, the eight paradoxes (docs/tasks/T-PD-19.md). One idea per screen: Folio
// with a speech bubble, a progress bar, one big pinned button. Works signed out and offline; nothing is scored or stored
// except "finished". Replayed from Profile ("The 8 paradoxes"), where finishing goes back instead of to Discover.
//
// T-PD-20: Folio is drawn in code (folio.tsx) and changes face with the screen (folio-moods.ts). The two PNGs in
// assets/mascot stay in the repo but are no longer bundled.

const AVATAR_SIZE = 96
const HERO_MAX = 240

export function ParadoxScreen({ replay = false }: { replay?: boolean }) {
  const insets = useSafeAreaInsets()
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<0 | 1 | null>(null)
  const [checked, setChecked] = useState(false)
  const step = STEPS[i]

  function finish() {
    setLocal(FINISHED)
    if (replay && router.canGoBack()) router.back()
    else router.replace('/discover')
  }
  function go(to: number) {
    setChosen(null)
    setChecked(false)
    setI(to)
  }
  function back() {
    if (i > 0) go(i - 1)
    else if (replay && router.canGoBack()) router.back()
  }
  function onPrimary() {
    if (step.kind === 'q' && !checked) return setChecked(true)
    if (i === TOTAL_STEPS - 1) return finish()
    go(i + 1)
  }

  // Android back steps back through the screens first.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (i === 0) return false
      go(i - 1)
      return true
    })
    return () => sub.remove()
  }, [i])

  const button = primaryButton(step, { checked, chosen })
  const canBack = i > 0 || replay

  return (
    <View style={{ backgroundColor: color.paper, flex: 1, paddingTop: insets.top }}>
      <StatusBar style="dark" />
      {/* Top: back, progress, Skip. */}
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2], paddingHorizontal: space[2] }}>
        <Pressable
          accessibilityLabel="Back"
          accessibilityRole="button"
          disabled={!canBack}
          onPress={back}
          style={{ alignItems: 'center', height: MIN_TOUCH, justifyContent: 'center', opacity: canBack ? 1 : 0, width: MIN_TOUCH }}
        >
          <Icon name="arrow-left" size={22} />
        </Pressable>
        <Progress at={i} />
        <Pressable
          accessibilityHint={replay ? 'Closes the introduction' : 'Goes straight to Discover'}
          accessibilityLabel="Skip introduction"
          accessibilityRole="button"
          onPress={finish}
          style={{ alignItems: 'center', justifyContent: 'center', minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, paddingHorizontal: 6 }}
        >
          <T variant="bodyStrong">{SKIP}</T>
        </Pressable>
      </View>

      {/* Middle: scrolls at large font sizes; the button stays pinned. */}
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, gap: space[5], paddingHorizontal: space.gutter, paddingVertical: space[4] }}
      >
        {step.kind === 'hero' ? (
          <HeroScreen step={step} />
        ) : (
          <QuestionScreen checked={checked} chosen={chosen} onChoose={setChosen} step={step} />
        )}
      </ScrollView>

      <View
        style={{
          backgroundColor: color.paper,
          borderTopColor: color.line,
          borderTopWidth: 1,
          paddingBottom: insets.bottom + space[3],
          paddingHorizontal: space.gutter,
          paddingTop: space[3],
        }}
      >
        <Button disabled={!button.enabled} label={button.label} onPress={onPrimary} size="large" />
      </View>
    </View>
  )
}

function Progress({ at }: { at: number }) {
  return (
    <View
      accessibilityLabel="Progress"
      accessibilityRole="progressbar"
      accessibilityValue={{ max: TOTAL_STEPS, min: 0, now: at + 1, text: progressText(at) }}
      style={{ backgroundColor: color.paperSunk, borderRadius: radius.full, flex: 1, height: 10, overflow: 'hidden' }}
    >
      <View style={{ backgroundColor: color.brand, borderRadius: radius.full, height: 10, width: `${((at + 1) / TOTAL_STEPS) * 100}%` }} />
    </View>
  )
}

/** The soft green rounded stage Folio stands on. It has the size the mascot image had, so the layout does not move. */
function Stage({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: FOLIO_STAGE,
        borderCurve: 'continuous',
        borderRadius: size >= 200 ? 32 : 28,
        height: size,
        width: size,
      }}
    >
      {children}
    </View>
  )
}

/** The speech bubble; its text is the screen's heading. It fades and rises in 180 ms when its words change. */
function Bubble({ text, tail, big }: { text: string; tail: 'down' | 'left'; big?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <Animated.View
      entering={reduced ? undefined : FadeInUp.duration(180).withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })}
      key={text}
      style={{ flex: tail === 'left' ? 1 : undefined, justifyContent: 'center' }}
    >
      <View style={{ backgroundColor: color.brandTint, borderRadius: radius.lg, padding: space[4] }}>
        <T accessibilityRole="header" variant={big ? 'lead' : 'bodyStrong'}>
          {text}
        </T>
      </View>
      <View
        pointerEvents="none"
        style={[
          { backgroundColor: color.brandTint, height: 14, position: 'absolute', transform: [{ rotate: '45deg' }], width: 14 },
          tail === 'down' ? { alignSelf: 'center', bottom: -6 } : { left: -6, top: 28 },
        ]}
      />
    </Animated.View>
  )
}

function HeroScreen({ step }: { step: Extract<Step, { kind: 'hero' }> }) {
  const { width } = useWindowDimensions()
  const size = Math.min(HERO_MAX, width - 2 * space.gutter)
  return (
    <View style={{ alignItems: 'center', flexGrow: 1, gap: space[5], justifyContent: 'center' }}>
      <View style={{ alignSelf: 'stretch', gap: space[3] }}>
        <Bubble big tail="down" text={stepBubble(step, false)} />
        {step.id === 'ready' ? (
          <T style={{ textAlign: 'center' }} variant="meta">
            {SMALL_PRINT}
          </T>
        ) : null}
      </View>
      <Stage size={size}>
        <Folio mood={stepMood(step.id, false)} size={size} />
      </Stage>
    </View>
  )
}

function QuestionScreen({
  step,
  chosen,
  checked,
  onChoose,
}: {
  step: Extract<Step, { kind: 'q' }>
  chosen: 0 | 1 | null
  checked: boolean
  onChoose: (c: 0 | 1) => void
}) {
  return (
    <>
      <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: space[4] }}>
        <Stage size={AVATAR_SIZE}>
          <Folio lookDown={looksAtChoices(chosen, checked)} mood={stepMood(step.id, checked)} size={AVATAR_SIZE} />
        </Stage>
        <Bubble tail="left" text={stepBubble(step, checked)} />
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: space[3] }}>
        {step.choices.map((label, k) => (
          <Choice
            checked={checked}
            key={label}
            label={label}
            onPress={() => onChoose(k as 0 | 1)}
            right={step.right === k}
            selected={chosen === k}
          />
        ))}
      </View>
    </>
  )
}

/**
 * A radio choice. Before Check: the selected one in brand. After Check: the choice the answer agrees with gets a green
 * tick, the other a neutral outline; never red, never "wrong".
 */
function Choice({
  label,
  selected,
  checked,
  right,
  onPress,
}: {
  label: string
  selected: boolean
  checked: boolean
  right: boolean
  onPress: () => void
}) {
  const reduced = useReducedMotion()
  const marked = checked ? right : selected
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: checked }}
      disabled={checked}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: marked ? color.brandTint : color.paper,
        borderColor: marked ? color.brand : color.lineStrong,
        borderRadius: radius.md,
        borderWidth: marked ? 2 : 1.5,
        flexDirection: 'row',
        gap: space[3],
        minHeight: 56,
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        transform: [{ scale: pressed && !reduced ? 0.98 : 1 }],
      })}
    >
      <T style={{ flex: 1 }} variant="bodyStrong">
        {label}
      </T>
      {checked && right ? <Icon name="circle-check" size={22} tone={color.brand} /> : null}
    </Pressable>
  )
}
