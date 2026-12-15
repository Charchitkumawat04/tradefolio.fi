import { color, font, gradient } from '@/theme/tokens'

/**
 * Each tab stack's `unstable_settings`: the root stays under any screen pushed into the stack, also from another tab
 * (Discover's "How we test" opens /profile/methodology). So the back arrow shows, hardware back pops within the stack
 * first, and re-pressing the tab pops to its root.
 */
export const TAB_STACK_SETTINGS = { anchor: 'index' }

/** What shows behind a screen while it moves in: the top of the page gradient (T-PD-25). */
export const PAGE_TOP = gradient.page.stops[0].color

/**
 * The native stack header of every nested screen: the system back arrow, the title in `bodyStrong` and no shadow. Its
 * background is the first stop of the page gradient (T-PD-25), so the page that `Screen` draws under it continues
 * without an edge. Screens do not draw their own back button or title.
 */
export const nestedHeader = {
  headerBackButtonDisplayMode: 'minimal',
  headerShadowVisible: false,
  headerShown: true,
  headerStyle: { backgroundColor: gradient.page.stops[0].color },
  headerTintColor: color.ink,
  headerTitleStyle: { color: color.ink, fontFamily: font.sansSemibold, fontSize: 16 },
} as const
