// T-PD-25: the two motions every screen shares. A card or a button shrinks to 0.98 while pressed. A screen change
// takes 220 ms, ease out. Reduce motion turns both off.
import { Easing, useReducedMotion } from 'react-native-reanimated'

import { motion } from '@/theme/tokens'

export const PRESS_SCALE = motion.pressScale
export const SCREEN_MS = motion.screenMs

/** The scale of a pressed card or button; 1 when not pressed or when reduce motion is on. */
export function pressScale(pressed: boolean, reduced: boolean): number {
  return pressed && !reduced ? PRESS_SCALE : 1
}

/**
 * For a `Pressable`'s style function: `style={({ pressed }) => [..., press(pressed)]}`. The scale is a transform, so
 * nothing around the control moves.
 */
export function usePressScale() {
  const reduced = useReducedMotion()
  return (pressed: boolean) => ({ transform: [{ scale: pressScale(pressed, reduced) }] })
}

/** Native stack options for a pushed screen. The duration applies where the platform lets the app set it. */
export function stackTransition(reduced: boolean) {
  return reduced
    ? ({ animation: 'none' } as const)
    : ({ animation: 'slide_from_right', animationDuration: SCREEN_MS } as const)
}

export function useStackTransition() {
  return stackTransition(useReducedMotion())
}

/** Options for the tab navigator: a 220 ms ease-out cross-fade between tabs, or none. */
export function tabTransition(reduced: boolean) {
  return reduced
    ? ({ animation: 'none' } as const)
    : ({
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: SCREEN_MS, easing: Easing.out(Easing.cubic) } },
      } as const)
}

export function useTabTransition() {
  return tabTransition(useReducedMotion())
}
