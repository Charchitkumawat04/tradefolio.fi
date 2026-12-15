import { BlurTargetView } from 'expo-blur'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { getLocal, setLocal } from '@/features/local/local-store'
import { startsTour, TOUR_END_ROUTE } from '@/features/tour/tour'
import { startTour } from '@/features/tour/tour-store'
import { color, glass, radius, shadow, space } from '@/theme/tokens'
import { InCard } from '@/ui/card'
import { GlassSurface } from '@/ui/glass'
import { PageWash } from '@/ui/gradient'
import { Button, CircleButton, Icon } from '@/ui/primitives'
import { MIN_TOUCH } from '@/ui/shared-sizes'
import { PAGE_TOP } from '@/ui/stack-header'
import { T } from '@/ui/text'

import {
  choiceLabel,
  LOOK_AROUND,
  NOT_QUITE,
  pickedWrong,
  primaryButton,
  progressText,
  SKIP,
  SMALL_PRINT,
  type Step,
  STEPS,
  stepBubble,
  THE_ANSWER,
  TOTAL_STEPS,
  wrongAnnouncement,
} from './copy'
import { Folio, FolioStage } from './folio'
import { looksAtChoices, stepMood } from './folio-moods'
import { type Finish, FINISHED, finishRoute } from './gate'

// T-PD-19: the first-run mascot onboarding, the eight paradoxes (docs/tasks/T-PD-19.md). One idea per screen: Folio
// with a speech bubble, a progress bar, one big pinned button. Works signed out and offline; nothing is scored or stored
// except "finished". Replayed from Profile ("The 8 paradoxes"), where finishing goes back instead of to Discover.
//
// T-PD-20: Folio is drawn in code (folio.tsx) and changes face with the screen (folio-moods.ts). The two PNGs in
// assets/mascot stay in the repo but are no longer bundled.
//
// T-PD-20 addendum (the founder overrides "never red"): after Check, a wrong pick gets a red outline, a cross and one
// short shake; the right card still gets its green outline and tick; Folio shows `oops` and says the wrong-answer
// callout. The button is "Continue" either way, and nothing is scored or stored.
//
// T-PD-25 §4: the same design language as the app. The page is the soft gradient; each choice is a white card; the
// button stands on a glass footer that the content scrolls under. Folio and every word are unchanged, except the last
// screen: its button is "Start with Learn" (opens Play on its Learn view) with "Look around" (opens Discover) under it.

const AVATAR_SIZE = 96
/** Head and shoulders, drawn a little larger than the stage so the cut edge of the body never shows as he bobs. */
const AVATAR_BLEED = 8
const HERO_MAX = 240

export function ParadoxScreen({ replay = false }: { replay?: boolean }) {
  const insets = useSafeAreaInsets()
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<0 | 1 | null>(null)
  const [checked, setChecked] = useState(false)
  const step = STEPS[i]
  // What the glass footer blurs: everything above it. The footer is drawn outside this view.
  const target = useRef<ComponentRef<typeof View>>(null)
  const [footerH, setFooterH] = useState(0)

  /** Skip keeps its earlier behaviour: Discover on a first run, back to Profile on a replay. */
  function finish(how: Finish = 'skip') {
    setLocal(FINISHED)
    // T-PD-31: after either button of the last screen, on a first run, the app tour follows. It starts on Discover
    // and ends there, so the tabs open on Discover; "Start with Learn" opens Learn whenever the tour does not run.
    const tour = startsTour({ how, replay, tourDone: getLocal().tourV1Done })
    if (tour) startTour()
    const to = tour ? TOUR_END_ROUTE : finishRoute(how)
    if (replay && router.canGoBack()) {
      // Opened from Profile: close the introduction first, then go where the button says (Skip only closes it).
      router.back()
      if (how !== 'skip') router.navigate(to)
    } else router.replace(to)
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
    if (step.kind === 'q' && !checked) {
      // A screen reader hears "Not quite" and the callout; the bubble shows the same words.
      if (pickedWrong(step, chosen, true)) AccessibilityInfo.announceForAccessibility(wrongAnnouncement(step))
      return setChecked(true)
    }
    if (i === TOTAL_STEPS - 1) return finish('learn')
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
  const last = i === TOTAL_STEPS - 1

  return (
    <View style={{ backgroundColor: PAGE_TOP, flex: 1 }}>
      <StatusBar style="dark" />
      <BlurTargetView ref={target} style={{ flex: 1 }}>
        <PageWash />
        <View style={{ flex: 1, paddingTop: insets.top }}>
          {/* Top: back, progress, Skip. */}
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2], paddingHorizontal: space[3] }}>
            {canBack ? (
              <CircleButton icon="arrow-left" label="Back" onPress={back} tone="glass" />
            ) : (
              <View style={{ height: MIN_TOUCH, width: MIN_TOUCH }} />
            )}
            <Progress at={i} />
            <Pressable
              accessibilityHint={replay ? 'Closes the introduction' : 'Goes straight to Discover'}
              accessibilityLabel="Skip introduction"
              accessibilityRole="button"
              onPress={() => finish('skip')}
              style={{ alignItems: 'center', justifyContent: 'center', minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, paddingHorizontal: 6 }}
            >
              <T variant="bodyStrong">{SKIP}</T>
            </Pressable>
          </View>

          {/* Middle: scrolls at large font sizes, under the glass footer; the buttons stay pinned. */}
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              gap: space[5],
              paddingBottom: space[4] + footerH,
              paddingHorizontal: space.gutter,
              paddingTop: space[4],
            }}
          >
            {step.kind === 'hero' ? (
              <HeroScreen step={step} />
            ) : (
              <QuestionScreen checked={checked} chosen={chosen} onChoose={setChosen} step={step} />
            )}
          </ScrollView>
        </View>
      </BlurTargetView>

      <GlassSurface
        blurTarget={target}
        edge={false}
        onLayout={(e) => setFooterH(e.nativeEvent.layout.height)}
        style={{
          borderTopColor: glass.edge,
          borderTopWidth: StyleSheet.hairlineWidth,
          bottom: 0,
          gap: space[2],
          left: 0,
          paddingBottom: insets.bottom + space[3],
          paddingHorizontal: space.gutter,
          paddingTop: space[3],
          position: 'absolute',
          right: 0,
        }}
      >
        {/* On glass a secondary button is the sunk pill with an ink label, as inside a card. */}
        <InCard.Provider value>
          <Button disabled={!button.enabled} label={button.label} onPress={onPrimary} size="large" />
          {last ? <Button label={LOOK_AROUND} onPress={() => finish('look')} variant="secondary" /> : null}
        </InCard.Provider>
      </GlassSurface>
    </View>
  )
}

function Progress({ at }: { at: number }) {
  return (
    <View
      accessibilityLabel="Progress"
      accessibilityRole="progressbar"
      accessibilityValue={{ max: TOTAL_STEPS, min: 0, now: at + 1, text: progressText(at) }}
      style={{ backgroundColor: color.line, borderRadius: radius.full, flex: 1, height: 10, overflow: 'hidden' }}
    >
      <View style={{ backgroundColor: color.brand, borderRadius: radius.full, height: 10, width: `${((at + 1) / TOTAL_STEPS) * 100}%` }} />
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
      <FolioStage size={size} tone="deep">
        <Folio mood={stepMood(step.id, false)} size={size} />
      </FolioStage>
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
        <FolioStage size={AVATAR_SIZE} tone="soft">
          <View style={{ left: -AVATAR_BLEED / 2, position: 'absolute', top: 0 }}>
            <Folio
              crop="head"
              lookDown={looksAtChoices(chosen, checked)}
              mood={stepMood(step.id, checked, pickedWrong(step, chosen, checked))}
              size={AVATAR_SIZE + AVATAR_BLEED}
            />
          </View>
        </FolioStage>
        <Bubble tail="left" text={stepBubble(step, checked, chosen)} />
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
 * A radio choice, drawn as a white card (T-PD-25). Before Check: the selected one in brand. After Check: the choice the answer agrees with gets a green
 * outline and tick; a wrong pick gets a red outline, a cross and one short shake (3 dp, 240 ms; none with reduced
 * motion); a card that was neither stays neutral. The tick and the cross have words for a screen reader, so colour is
 * never the only signal.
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
  const wrongPick = checked && selected && !right
  const x = useSharedValue(0)
  useEffect(() => {
    if (!wrongPick || reduced) {
      x.value = 0
      return
    }
    x.value = withSequence(
      withTiming(-3, { duration: 40 }),
      withTiming(3, { duration: 80 }),
      withTiming(-3, { duration: 80 }),
      withTiming(0, { duration: 40 }),
    )
  }, [reduced, wrongPick, x])
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }))
  return (
    <Animated.View style={shake}>
      <Pressable
        accessibilityLabel={choiceLabel(label, { checked, right, selected })}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected, disabled: checked }}
        disabled={checked}
        onPress={onPress}
        style={({ pressed }) => ({
          alignItems: 'center',
          backgroundColor: wrongPick ? color.dangerTint : marked ? color.brandTint : color.paper,
          // A card has no border of its own; the outline is the state. Its width is constant, so nothing moves.
          borderColor: wrongPick ? color.down : marked ? color.brand : 'transparent',
          borderCurve: 'continuous',
          borderRadius: radius.card,
          borderWidth: 2,
          boxShadow: shadow.card,
          flexDirection: 'row',
          gap: space[3],
          minHeight: 64,
          paddingHorizontal: space[5],
          paddingVertical: space[3],
          transform: [{ scale: pressed && !reduced ? 0.98 : 1 }],
        })}
      >
        <T style={{ flex: 1 }} variant="bodyStrong">
          {label}
        </T>
        {checked && right ? (
          <View accessibilityLabel={THE_ANSWER} accessibilityRole="image" accessible>
            <Icon name="circle-check" size={22} tone={color.brand} />
          </View>
        ) : null}
        {wrongPick ? (
          <View accessibilityLabel={NOT_QUITE} accessibilityRole="image" accessible>
            <Icon name="circle-x" size={22} tone={color.down} />
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  )
}
