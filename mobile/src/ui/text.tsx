import { Text, type TextProps, type TextStyle, useWindowDimensions } from 'react-native'

import { color, font } from '@/theme/tokens'

// Type roles (SIMPLE_CHANGES.md §1.4). Sizes are sp and follow the system font size. `display` (Instrument Sans 600)
// sets titles, claims and figures; Inter sets everything else. No italic anywhere. No text is smaller than 12 sp.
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

/** Below this width (dp) `claim` and the grade line step down one size (§1.4, "Narrow phones"). */
export const NARROW_DP = 380

export const typeScale: Record<TypeRole, TextStyle> = {
  /** The title of a tab's root screen. */
  screenTitle: { fontFamily: font.display, fontSize: 28, letterSpacing: -0.98, lineHeight: 34, color: color.ink },
  /** What the rule saw, on the evidence screen; the challenge question. */
  claimLarge: { fontFamily: font.display, fontSize: 22, letterSpacing: -0.66, lineHeight: 28, color: color.ink },
  /** What the rule saw, in a Discover row. 16 / 22 below 380 dp. */
  claim: { fontFamily: font.display, fontSize: 17, letterSpacing: -0.34, lineHeight: 24, color: color.ink },
  /** Retired (no italic in the green look). Renders as `body` until its call sites are gone. */
  says: { fontFamily: font.sans, fontSize: 16, lineHeight: 24, color: color.ink },
  /** The one line that opens a screen. */
  lead: { fontFamily: font.display, fontSize: 22, letterSpacing: -0.66, lineHeight: 28, color: color.ink },
  /** The title of the panel after a challenge answer (coloured `brand` there). */
  verdict: { fontFamily: font.display, fontSize: 17, letterSpacing: -0.34, lineHeight: 24, color: color.ink },
  /** A row's second line; a short explanation. */
  note: { fontFamily: font.sans, fontSize: 15, lineHeight: 21, color: color.ink },
  /** The grade line. 14 / 20 below 380 dp (GradeLine sets it). */
  noteStrong: { fontFamily: font.sansSemibold, fontSize: 15, lineHeight: 20, color: color.ink },
  /** Explanations, settings descriptions. */
  body: { fontFamily: font.sans, fontSize: 16, lineHeight: 24, color: color.ink },
  /** Row titles, emphasised body. */
  bodyStrong: { fontFamily: font.sansSemibold, fontSize: 16, lineHeight: 24, color: color.ink },
  /** A price on a chart screen; the paper balance. At most one per screen. */
  figure: { fontFamily: font.display, fontSize: 34, letterSpacing: -0.68, lineHeight: 40, color: color.ink },
  /** A figure in a row. */
  figureSmall: { fontFamily: font.display, fontSize: 21, letterSpacing: -0.42, lineHeight: 27, color: color.ink },
  /** Button labels. */
  button: { fontFamily: font.sansSemibold, fontSize: 16, lineHeight: 20 },
  /** Ticker, time frame, timestamp; small print. */
  meta: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: color.muted },
  /** Required notices. Never smaller than this. */
  notice: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: color.muted },
  /** Tab labels and chart axis labels only. The smallest size in the app. */
  label: { fontFamily: font.sansMedium, fontSize: 12, lineHeight: 16, color: color.muted },
  /** A hash or wallet address, compared character by character. System monospace. */
  mono: { fontFamily: font.mono, fontSize: 13, lineHeight: 18, color: color.ink },
}

const CLAIM_NARROW: TextStyle = { fontSize: 16, lineHeight: 22 }

/**
 * Text in one of the roles. Font scaling stays on and text wraps; only `figure` is capped (at 1.4), because a clipped
 * price is worse than a smaller one.
 */
export function T({ variant = 'body', style, tone, ...rest }: TextProps & { variant?: TypeRole; tone?: string }) {
  const { width } = useWindowDimensions()
  return (
    <Text
      maxFontSizeMultiplier={variant === 'figure' ? 1.4 : undefined}
      {...rest}
      style={[
        typeScale[variant],
        variant === 'claim' && width < NARROW_DP ? CLAIM_NARROW : null,
        { fontVariant: ['tabular-nums'] },
        tone ? { color: tone } : null,
        style,
      ]}
    />
  )
}
