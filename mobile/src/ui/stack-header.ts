import { color, font, gradient } from '@/theme/tokens'

/**
 * Each tab stack's `unstable_settings`: the root stays under any screen pushed into the stack, also from another tab
 * (Discover's "How we test" opens /profile/methodology). So the back arrow shows, hardware back pops within the stack
 * first, and re-pressing the tab pops to its root.
 */
export const TAB_STACK_SETTINGS = { anchor: 'index' }

/**
 * The native stack header of every nested screen: the system back arrow, the title in `bodyStrong` and no shadow. Its
 * background is the wash's first stop, so the wash that `Screen` draws under it continues without an edge
 * (SIMPLE_CHANGES.md §1.2). Screens do not draw their own back button or title.
 */
export const nestedHeader = {
  headerBackButtonDisplayMode: 'minimal',
  headerShadowVisible: false,
  headerShown: true,
  headerStyle: { backgroundColor: gradient.wash.stops[0].color },
  headerTintColor: color.ink,
  headerTitleStyle: { color: color.ink, fontFamily: font.sansSemibold, fontSize: 16 },
} as const
