// T-PD-23: the cards of Discover. The founder asked for this pattern on Discover; the other screens keep rows and
// sections on the page (primitives.tsx). A card is white on the `paperSunk` page, radius `lg`, one soft shadow, no
// border. Short figures go two to a row; charts, signals and long notices take the full width.
import { Children, type ReactNode } from 'react'
import { Pressable, useWindowDimensions, View, type ViewStyle } from 'react-native'

import { color, radius, shadow, space } from '@/theme/tokens'
import { gridColumns, gridSlices } from '@/ui/card-grid'
import { T } from '@/ui/text'

/** Padding inside a card and the gap between two cards, in dp. */
export const CARD_PAD = space[4]
export const CARD_GAP = space[3]
/** A figure card is at least this tall, so the value sits low in the card with air above it. */
export const FIGURE_CARD_MIN_HEIGHT = 124

const SURFACE: ViewStyle = {
  backgroundColor: color.paper,
  borderCurve: 'continuous',
  borderRadius: radius.lg,
  boxShadow: shadow.card,
  // Two cards in one row of a grid end at the same height, whatever each holds.
  flexGrow: 1,
}

/**
 * A white card. With `onPress` the whole card is one button (ripple and a `paperSunk` pressed fill, clipped to the
 * radius); it then needs an accessible name.
 */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  gap = space[2],
}: {
  children: ReactNode
  onPress?: () => void
  accessibilityLabel?: string
  accessibilityHint?: string
  style?: ViewStyle
  gap?: number
}) {
  if (!onPress) return <View style={[SURFACE, { gap, padding: CARD_PAD }, style]}>{children}</View>
  return (
    <View style={[SURFACE, style]}>
      <Pressable
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        android_ripple={{ borderless: false, color: color.line, foreground: true }}
        onPress={onPress}
        style={({ pressed }) => ({
          backgroundColor: pressed ? color.paperSunk : color.paper,
          borderCurve: 'continuous',
          borderRadius: radius.lg,
          flexGrow: 1,
          gap,
          overflow: 'hidden',
          padding: CARD_PAD,
        })}
      >
        {children}
      </Pressable>
    </View>
  )
}

/**
 * The content of a figure card, top to bottom: a small label, then lower in the card the large bold value and one
 * small muted line under it. `label` and `sub` may be text or a small row (a coin mark and a ticker, a change with
 * its arrow).
 */
export function Figure({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <View style={{ flexGrow: 1, gap: space[3], justifyContent: 'space-between', minHeight: FIGURE_CARD_MIN_HEIGHT - 2 * CARD_PAD }}>
      {typeof label === 'string' ? <T variant="note">{label}</T> : label}
      <View style={{ gap: 2 }}>
        {typeof value === 'string' ? (
          <T adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} variant="figureSmall">
            {value}
          </T>
        ) : (
          value
        )}
        {/* The line keeps its height while empty, so two cards in a row stay level. */}
        <View style={{ minHeight: 18 }}>{typeof sub === 'string' ? <T variant="meta">{sub}</T> : sub}</View>
      </View>
    </View>
  )
}

/**
 * Cards in a grid: two to a row, and an odd last card takes the full width. One column when the system font is large
 * (ui/card-grid.ts). Every card in a row has the same height.
 */
export function CardGrid({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions()
  const items = Children.toArray(children)
  return (
    <View style={{ gap: CARD_GAP }}>
      {gridSlices(items.length, gridColumns(fontScale)).map(([from, to]) => (
        <View key={from} style={{ flexDirection: 'row', gap: CARD_GAP }}>
          {items.slice(from, to).map((child, i) => (
            <View key={i} style={{ flex: 1 }}>
              {child}
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}

/** The start of a section: a short heading, and one line of description under it. The cards follow. */
export function SectionIntro({ title, text }: { title: string; text?: string }) {
  return (
    <View style={{ gap: 2, marginTop: space[1] }}>
      <T accessibilityRole="header" variant="verdict">
        {title}
      </T>
      {text ? <T variant="meta">{text}</T> : null}
    </View>
  )
}
