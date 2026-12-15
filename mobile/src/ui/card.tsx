// The cards of every screen (T-PD-23 began them on Discover; T-PD-25 makes them the one design language). A card is
// white on the soft gradient page, radius 28, one soft shadow, no border. Short figures go two to a row (`StatCard` in
// a `CardGrid`); charts, signals, lists and long notices take the full width. A pressed card shrinks to 0.98. A main
// screen opens with one `Hero`: a large centred figure with a small label above it.
import { Children, createContext, type ReactNode, useContext } from 'react'
import { Pressable, useWindowDimensions, View, type ViewStyle } from 'react-native'

import { color, radius, shadow, space } from '@/theme/tokens'
import { gridColumns, gridSlices } from '@/ui/card-grid'
import { usePressScale } from '@/ui/motion'
import { T } from '@/ui/text'

/** Padding inside a card and the gap between two cards, in dp. */
export const CARD_PAD = space[4]
export const CARD_GAP = space[3]
/** A figure card is at least this tall, so the value sits low in the card with air above it. */
export const FIGURE_CARD_MIN_HEIGHT = 124

/**
 * True for everything inside a card. A card inside a card draws no second surface, and rows inside a card drop their
 * own side padding and hairline (ui/primitives.tsx), so nothing is ever boxed twice.
 */
export const InCard = createContext(false)

const SURFACE: ViewStyle = {
  backgroundColor: color.paper,
  borderCurve: 'continuous',
  borderRadius: radius.card,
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
  const press = usePressScale()
  const nested = useContext(InCard)
  if (nested) {
    // Already on a card: a plain group, still pressable.
    if (!onPress) return <View style={[{ gap }, style]}>{children}</View>
    return (
      <Pressable
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [{ gap, opacity: pressed ? 0.7 : 1 }, style]}
      >
        {children}
      </Pressable>
    )
  }
  if (!onPress) {
    return (
      <InCard.Provider value>
        <View style={[SURFACE, { gap, padding: CARD_PAD }, style]}>{children}</View>
      </InCard.Provider>
    )
  }
  return (
    <InCard.Provider value>
      <Pressable
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        onPress={onPress}
        // The shadow belongs to the same view that scales, so the whole card shrinks to 0.98 as one piece.
        style={({ pressed }) => [SURFACE, style, press(pressed)]}
      >
        {({ pressed }) => (
          <View
            style={{
              backgroundColor: pressed ? color.paperSunk : color.paper,
              borderCurve: 'continuous',
              borderRadius: radius.card,
              flexGrow: 1,
              gap,
              padding: CARD_PAD,
            }}
          >
            {children}
          </View>
        )}
      </Pressable>
    </InCard.Provider>
  )
}

/** The surface alone, for a primitive that lays out its own inside (`Section` in ui/primitives.tsx). */
export const CARD_SURFACE = SURFACE

/**
 * The figure a main screen opens with (T-PD-25, A0's addition): a small label, one large centred value under it, and
 * an optional small line. On the page, not in a card. Read as one sentence by a screen reader.
 */
export function Hero({
  label,
  value,
  sub,
  accessibilityLabel,
}: {
  label: string
  value: string
  sub?: string
  accessibilityLabel?: string
}) {
  return (
    <View
      accessibilityLabel={accessibilityLabel ?? [label, value, sub].filter(Boolean).join(', ')}
      accessible
      style={{ alignItems: 'center', gap: space[1], paddingBottom: space[2], paddingTop: space[4] }}
    >
      <T style={{ textAlign: 'center' }} variant="note" tone={color.muted}>
        {label}
      </T>
      <T
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        numberOfLines={1}
        style={{ fontSize: HERO_SIZE, letterSpacing: -1.2, lineHeight: HERO_SIZE + 8, textAlign: 'center' }}
        variant="figure"
      >
        {value}
      </T>
      {sub ? (
        <T style={{ textAlign: 'center' }} variant="meta">
          {sub}
        </T>
      ) : null}
    </View>
  )
}

/** The hero figure's size, dp at font scale 1. */
export const HERO_SIZE = 44

/**
 * A stat: a small label at the top, the large value lower in the card, one small muted line under it. Put two in a
 * `CardGrid` row. With `onPress` the whole card is a button and needs `accessibilityLabel`.
 */
export function StatCard({
  label,
  value,
  sub,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  onPress?: () => void
  accessibilityLabel?: string
  accessibilityHint?: string
}) {
  return (
    <Card accessibilityHint={accessibilityHint} accessibilityLabel={accessibilityLabel} onPress={onPress}>
      <Figure label={label} sub={sub} value={value} />
    </Card>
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

/**
 * The start of a section: a short heading, one line of description under it, and an optional slot at the right (a
 * count, a text link). The cards follow.
 */
export function SectionHeader({ title, text, right }: { title: string; text?: string; right?: ReactNode }) {
  return (
    <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: space[3], marginTop: space[1] }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T accessibilityRole="header" variant="verdict">
          {title}
        </T>
        {text ? <T variant="meta">{text}</T> : null}
      </View>
      {right}
    </View>
  )
}

/** A section of a screen: its `SectionHeader`, then its cards, 12 dp apart. */
export function CardSection({
  title,
  text,
  right,
  children,
}: {
  title: string
  text?: string
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <View style={{ gap: space[3] }}>
      <SectionHeader right={right} text={text} title={title} />
      {children}
    </View>
  )
}

/** The name T-PD-23 gave `SectionHeader`; kept so its call sites do not change. */
export const SectionIntro = SectionHeader

/**
 * Rows grouped in one card (Profile's settings, a list of lessons). The card gives the side padding; each child is one
 * row, with a hairline between it and the next.
 */
export function CardGroup({ children }: { children: ReactNode }) {
  const items = Children.toArray(children)
  return (
    <InCard.Provider value>
      <View style={[SURFACE, { paddingHorizontal: CARD_PAD, paddingVertical: space[1] }]}>
        {items.map((child, i) => (
          <View key={i} style={i > 0 ? { borderTopColor: color.line, borderTopWidth: 1 } : null}>
            {child}
          </View>
        ))}
      </View>
    </InCard.Provider>
  )
}
