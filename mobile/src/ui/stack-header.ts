import { color, font } from '@/theme/tokens'

/**
 * The native stack header of every nested screen (DESIGN.md §7.8): the system back arrow, the title in `bodyStrong`,
 * a `paper` background and no shadow. Screens do not draw their own back button or title.
 */
export const nestedHeader = {
  headerBackButtonDisplayMode: 'minimal',
  headerShadowVisible: false,
  headerShown: true,
  headerStyle: { backgroundColor: color.paper },
  headerTintColor: color.ink,
  headerTitleStyle: { color: color.ink, fontFamily: font.sansSemibold, fontSize: 16 },
} as const
