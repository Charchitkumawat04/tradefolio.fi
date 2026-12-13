import { Text, type TextProps, type TextStyle } from 'react-native'

import { color, font } from '@/theme/tokens'

// Type roles, DESIGN.md §3.2. Sizes are sp and follow the system font size. Serif means "this is a claim": Literata is
// used only for the rule's statement, the user's answer and the brand's own headline (`claimLarge`, `claim`, `says`).
// Everything else is Libre Franklin. No text is smaller than 12 sp; notices are 13.
export type TypeRole =
  | 'screenTitle'
  | 'claimLarge'
  | 'claim'
  | 'says'
  | 'lead'
  | 'verdict'
  | 'note'
  | 'noteStrong'
  | 'body'
  | 'bodyStrong'
  | 'figure'
  | 'figureSmall'
  | 'button'
  | 'meta'
  | 'notice'
  | 'label'
  | 'mono'

export const typeScale: Record<TypeRole, TextStyle> = {
  /** Title in the top app bar. */
  screenTitle: { fontFamily: font.sansBold, fontSize: 22, letterSpacing: -0.33, lineHeight: 28, color: color.ink },
  /** The rule's statement on a detail screen; the challenge question. */
  claimLarge: { fontFamily: font.serif, fontSize: 25, letterSpacing: -0.375, lineHeight: 31, color: color.ink },
  /** The rule's statement in a list row. */
  claim: { fontFamily: font.serif, fontSize: 21, letterSpacing: -0.21, lineHeight: 27, color: color.ink },
  /** "The rule says go long." "You said: up." */
  says: { fontFamily: font.serifItalic, fontSize: 16, lineHeight: 23, color: color.muted },
  /** The one summary line that opens a screen ("0 of 24 …"). At most one per screen. */
  lead: { fontFamily: font.sansBold, fontSize: 21, letterSpacing: -0.315, lineHeight: 27, color: color.ink },
  /** Our verdict. Pencil when it is ours (the Note sets it). */
  verdict: { fontFamily: font.sansBold, fontSize: 17, letterSpacing: -0.085, lineHeight: 24, color: color.ink },
  /** Our sentence under the verdict; a row's second line (muted). */
  note: { fontFamily: font.sans, fontSize: 15, lineHeight: 21, color: color.ink2 },
  /** "Rule triggered" above the verdict; a list group heading. */
  noteStrong: { fontFamily: font.sansMedium, fontSize: 15, lineHeight: 21, color: color.ink },
  /** Explanations, settings descriptions. */
  body: { fontFamily: font.sans, fontSize: 16, lineHeight: 24, color: color.ink2 },
  /** List row titles, emphasised body. */
  bodyStrong: { fontFamily: font.sansSemibold, fontSize: 16, lineHeight: 24, color: color.ink },
  /** The current price on a chart screen; a paper balance. At most one per screen. */
  figure: { fontFamily: font.sansSemibold, fontSize: 34, letterSpacing: -0.68, lineHeight: 40, color: color.ink },
  /** A figure in a row. */
  figureSmall: { fontFamily: font.sansSemibold, fontSize: 21, letterSpacing: -0.21, lineHeight: 27, color: color.ink },
  /** Button labels. */
  button: { fontFamily: font.sansSemibold, fontSize: 16, lineHeight: 20 },
  /** Pair, time frame, timestamp. The pair itself is set in sansSemibold, ink. */
  meta: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: color.muted },
  /** Required notices. Never smaller than this. */
  notice: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: color.muted },
  /** Bottom navigation labels and chart axis labels only. The smallest size in the app. */
  label: { fontFamily: font.sansMedium, fontSize: 12, lineHeight: 16, color: color.muted },
  /** A hash or wallet address, compared character by character. System monospace. */
  mono: { fontFamily: font.mono, fontSize: 13, lineHeight: 18, color: color.ink },
}

/**
 * Text in one of the roles. Font scaling stays on and text wraps; only `figure` is capped (at 1.4), because a clipped
 * price is worse than a smaller one (DESIGN.md §3.2).
 */
export function T({ variant = 'body', style, tone, ...rest }: TextProps & { variant?: TypeRole; tone?: string }) {
  return (
    <Text
      maxFontSizeMultiplier={variant === 'figure' ? 1.4 : undefined}
      {...rest}
      style={[typeScale[variant], { fontVariant: ['tabular-nums'] }, tone ? { color: tone } : null, style]}
    />
  )
}
