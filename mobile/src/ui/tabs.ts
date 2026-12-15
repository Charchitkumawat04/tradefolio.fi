// T-PD-23: the navigation bar's tabs and the sizes of its expanding pill. Pure data and arithmetic, no React, so the
// layout, the bar and the tests read one source.
import { motion } from '@/theme/tokens'

export type TabItem = { name: string; title: string; icon: 'discover' | 'play' | 'diary' | 'profile' }

/** The Diary tab's name, on the bar and as its page title. */
export const DIARY_TITLE = 'Trading diary'

/** The three tabs on the bar, in order. Profile is not on the bar: the green button at the top right opens it. */
export const TAB_ITEMS: readonly TabItem[] = [
  { icon: 'discover', name: 'discover', title: 'Discover' },
  { icon: 'play', name: 'play', title: 'Play' },
  { icon: 'diary', name: 'diary', title: DIARY_TITLE },
]

/**
 * Profile stays a route of the tab navigator, so `/profile` and every `/profile/...` link keeps working and its
 * screens keep the bar; it only has no item on the bar.
 */
export const PROFILE_ROUTE = { name: 'profile', title: 'Profile' } as const

/** The pill of one tab, in dp. Collapsed it is the icon alone; expanded, the icon and the label side by side. */
export const PILL = {
  /** Width with the icon only. Also the touch target's width, so at least 48. */
  collapsed: 52,
  /** Space after the label. */
  endPad: 18,
  /** Between the icon and the label. */
  gap: 8,
  /** Height of the pill and of the touch target. */
  height: 48,
  icon: 24,
  /** The icon's left edge. (collapsed - icon) / 2, so the icon does not move when the pill grows. */
  iconLeft: 14,
  /** Width and label opacity, ease out; 0 with reduced motion. */
  ms: motion.tabMs,
} as const

/**
 * The label follows the system font size up to this and no further, so "Trading diary" and two collapsed tabs always
 * fit a 360 dp screen (at 1.3 it would touch the limit). 15 sp at 1.2 is 18 sp.
 */
export const LABEL_MAX_SCALE = 1.2

/** Where the label starts inside the pill. */
export const LABEL_LEFT = PILL.iconLeft + PILL.icon + PILL.gap

/** The widest the active pill may be, so the bar never leaves the screen: the room left by the other, collapsed tabs. */
export function maxExpanded(barInnerWidth: number, tabs: number, gap: number): number {
  return Math.max(PILL.collapsed, barInnerWidth - (tabs - 1) * (PILL.collapsed + gap))
}

/** The active pill's width for a label of this measured width. */
export function expandedWidth(labelWidth: number, max: number): number {
  const natural = LABEL_LEFT + Math.ceil(labelWidth) + PILL.endPad
  return Math.max(PILL.collapsed, Math.min(natural, max))
}

/** The pill's width part-way through the change: `on` runs from 0 (icon only) to 1 (icon and label). */
export function pillWidth(on: number, expanded: number): number {
  'worklet'
  return PILL.collapsed + (expanded - PILL.collapsed) * on
}

/** A first guess at a label's width before it is measured (15 sp, weight 600). */
export function guessLabelWidth(title: string): number {
  return Math.ceil(title.length * 8.2)
}
