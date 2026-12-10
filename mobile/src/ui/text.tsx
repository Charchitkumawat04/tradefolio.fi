import { Text, type TextProps, type TextStyle } from 'react-native'

import { color, font } from '@/theme/tokens'

// Type roles mapped from the landing (design/tokens.json "type"), scaled for a phone.
export type TypeRole =
  | 'display'
  | 'title'
  | 'serif'
  | 'cardTitle'
  | 'price'
  | 'priceSmall'
  | 'lead'
  | 'body'
  | 'bodyStrong'
  | 'small'
  | 'micro'
  | 'eyebrow'
  | 'mono'
  | 'button'

export const typeScale: Record<TypeRole, TextStyle> = {
  // display: General Sans 600, tight tracking (landing h1/h2 use -0.045 / -0.035 em)
  display: { fontFamily: font.display, fontSize: 34, letterSpacing: -34 * 0.035, lineHeight: 38, color: color.ink },
  title: { fontFamily: font.display, fontSize: 26, letterSpacing: -26 * 0.03, lineHeight: 30, color: color.ink },
  // landing h2 serif accent: Instrument Serif italic, -0.01em
  serif: { fontFamily: font.serif, fontSize: 30, letterSpacing: -0.3, lineHeight: 34, color: color.ink },
  // landing card title: 20/23, -0.02em
  cardTitle: { fontFamily: font.display, fontSize: 19, letterSpacing: -0.38, lineHeight: 23, color: color.ink },
  price: { fontFamily: font.display, fontSize: 36, letterSpacing: -1.2, lineHeight: 40, color: color.ink },
  priceSmall: { fontFamily: font.display, fontSize: 22, letterSpacing: -0.5, lineHeight: 26, color: color.ink },
  lead: { fontFamily: font.body, fontSize: 16, letterSpacing: -0.16, lineHeight: 24, color: color.inkMuted },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22, color: color.inkMuted },
  bodyStrong: { fontFamily: font.bodyMedium, fontSize: 15, lineHeight: 22, color: color.ink },
  small: { fontFamily: font.bodyMedium, fontSize: 13, letterSpacing: -0.06, lineHeight: 18, color: color.inkMuted },
  micro: { fontFamily: font.bodyMedium, fontSize: 11.5, lineHeight: 15, color: color.inkMuted },
  // landing eyebrow: Geist Mono 500 12px, +0.08em, uppercase
  eyebrow: { fontFamily: font.mono, fontSize: 11.5, letterSpacing: 0.92, lineHeight: 15, color: color.brand, textTransform: 'uppercase' },
  mono: { fontFamily: font.mono, fontSize: 12.5, lineHeight: 16, color: color.inkMuted },
  button: { fontFamily: font.bodyMedium, fontSize: 15, letterSpacing: -0.15, lineHeight: 20 },
}

export function T({
  variant = 'body',
  style,
  tone,
  ...rest
}: TextProps & { variant?: TypeRole; tone?: string }) {
  return (
    <Text
      maxFontSizeMultiplier={variant === 'display' || variant === 'price' ? 1.4 : 1.8}
      {...rest}
      style={[typeScale[variant], { fontVariant: ['tabular-nums'] }, tone ? { color: tone } : null, style]}
    />
  )
}
