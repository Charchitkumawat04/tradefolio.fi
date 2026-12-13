import { HeaderShownContext } from 'expo-router/react-navigation'
import { type ComponentProps, type ComponentRef, type ReactNode, type RefObject, useContext, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, View, type ViewStyle } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { color, font, radius, space } from '@/theme/tokens'
import { DISCLOSURE_OPEN_BY_DEFAULT, disclosureA11yState, nextExpanded } from '@/ui/disclosure'
import { LUCIDE, type LucideName } from '@/ui/icons.generated'
import { MIN_TOUCH, STATUS_SCRIM } from '@/ui/shared-sizes'
import { T } from '@/ui/text'

// The "Checked" primitives (DESIGN.md §7). There is no card: content is a row or a section on the page, separated by
// space or one `line` hairline. No gradient, shadow, translucent layer or pill anywhere in this file.

export type IconName = LucideName
/** What a ref to the screen's scroll view holds (scrollTo and friends). */
export type ScrollHandle = ComponentRef<typeof ScrollView>

/** The ripple and pressed fill of anything pressable (DESIGN.md §7.2, §7.6). */
const RIPPLE = { borderless: false, color: color.line, foreground: true } as const

// ---------- icons (DESIGN.md §6.1) ----------

/**
 * A Lucide icon (ISC, vendored). Sizes 16, 20 and 24; stroke 2. The margin mark uses 2.6 (`Note`), the active
 * navigation item 2.5. Icons take the colour of the text beside them and are hidden from screen readers: the words
 * next to them carry the meaning.
 */
export function Icon({
  name,
  size = 20,
  tone = color.ink,
  stroke = 2,
}: {
  name: IconName
  size?: number
  tone?: string
  stroke?: number
}) {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${tone}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${LUCIDE[name]}</svg>`
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }}>
      <SvgXml height={size} width={size} xml={xml} />
    </View>
  )
}

// ---------- our voice: the Note (DESIGN.md §1, §7.1) ----------

/** The four marks of the margin column: the claim did not hold up, cannot be judged, held up, not checked yet. */
export type Mark = 'cross' | 'dash' | 'tick' | 'clock'
const MARK_ICON: Record<Mark, IconName> = { clock: 'clock', cross: 'x', dash: 'minus', tick: 'check' }

/**
 * tradefolio.fi's note under a claim. A 36 dp margin column holds the mark (24 dp, stroke 2.6, pencil); the optional
 * kind ("Rule triggered"), the verdict and the sentence are pencil; an optional notice sits below in muted, on the
 * same left edge. Kind and verdict are read as one phrase, "Rule triggered · No edge after costs" (ADR 0003).
 * On paper by default; on `pencilTint` only for the challenge reveal.
 */
export function Note({
  mark,
  kind,
  verdict,
  verdictStyle = 'verdict',
  children,
  notice,
  tint,
  accessible = true,
}: {
  mark?: Mark
  kind?: string
  verdict?: string
  /** `lead` for the one summary line that opens a screen ("0 of 24 …"). */
  verdictStyle?: 'verdict' | 'lead'
  /** The sentence(s) under the verdict, in pencil. */
  children?: ReactNode
  notice?: string
  tint?: boolean
  /** False when a parent (a pressable row) already reads the whole thing as one element. */
  accessible?: boolean
}) {
  const sentence =
    typeof children === 'string' ? (
      <T style={{ marginTop: 2 }} tone={color.pencil} variant="note">
        {children}
      </T>
    ) : (
      children
    )
  const label = [kind && verdict ? `${kind} · ${verdict}` : (kind ?? verdict), typeof children === 'string' ? children : null, notice]
    .filter(Boolean)
    .join('. ')
  return (
    <View
      accessibilityLabel={accessible ? `tradefolio.fi’s check: ${label}` : undefined}
      accessible={accessible}
      style={tint ? { backgroundColor: color.pencilTint, borderRadius: radius.md, padding: space[4] } : undefined}
    >
      <View style={{ flexDirection: 'row' }}>
        <View style={{ paddingTop: verdictStyle === 'lead' ? 2 : 0, width: space.margin }}>
          {mark ? <Icon name={MARK_ICON[mark]} size={24} stroke={2.6} tone={color.pencil} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          {kind ? (
            <T tone={color.pencil} variant="noteStrong">
              {kind}
            </T>
          ) : null}
          {verdict ? (
            <T tone={color.pencil} variant={verdictStyle}>
              {verdict}
            </T>
          ) : null}
          {sentence}
        </View>
      </View>
      {notice ? (
        <T style={{ marginLeft: space.margin, marginTop: 10 }} variant="notice">
          {notice}
        </T>
      ) : null}
    </View>
  )
}

// ---------- surfaces ----------

/**
 * A group of related content on the page: no box, no radius, no shadow. One `line` hairline above it separates it
 * from what comes before (DESIGN.md §4.4 level 0). Replaces the retired Card.
 */
export function Section({ children, style, divided = true }: { children: ReactNode; style?: ViewStyle; divided?: boolean }) {
  return (
    <View
      style={[
        { gap: space[3] },
        divided ? { borderTopColor: color.line, borderTopWidth: 1, paddingTop: space[5] } : null,
        style,
      ]}
    >
      {children}
    </View>
  )
}

/**
 * A full-width pressable row on the page (the signal row, DESIGN.md §7.2): padding 20 top, 16 bottom, 20 at the
 * sides, one hairline under it, `paperSunk` and the ripple when pressed. Place it with `bleed` inside a Screen so the
 * hairline runs the full width.
 */
export function PressableRow({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  bleed = true,
  style,
}: {
  children: ReactNode
  onPress: () => void
  accessibilityLabel: string
  accessibilityHint?: string
  bleed?: boolean
  style?: ViewStyle
}) {
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      android_ripple={RIPPLE}
      onPress={onPress}
      style={({ pressed }) => [
        {
          backgroundColor: pressed ? color.paperSunk : color.paper,
          borderBottomColor: color.line,
          borderBottomWidth: 1,
          paddingBottom: space[4],
          paddingHorizontal: space.gutter,
          paddingTop: space[5],
        },
        bleed ? { marginHorizontal: -space.gutter } : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  )
}

/**
 * A row that opens in place (DESIGN.md §7.7): title, an optional one-line summary, and `chevron-down`, which turns
 * when open. Closed by default (ui/disclosure.ts). The content opens below, on the page.
 */
export function Disclosure({
  title,
  summary,
  children,
  defaultOpen = DISCLOSURE_OPEN_BY_DEFAULT,
}: {
  title: string
  summary?: string
  children: ReactNode
  defaultOpen?: boolean
  /** Kept for old call sites; a disclosure never has a box now. */
  flat?: boolean
}) {
  const [expanded, setExpanded] = useState(defaultOpen)
  return (
    <View>
      <Pressable
        accessibilityLabel={summary ? `${title}, ${summary}` : title}
        accessibilityRole="button"
        accessibilityState={disclosureA11yState(expanded)}
        android_ripple={RIPPLE}
        onPress={() => setExpanded((e) => nextExpanded(e))}
        style={({ pressed }) => ({
          alignItems: 'center',
          backgroundColor: pressed ? color.paperSunk : 'transparent',
          flexDirection: 'row',
          gap: space[3],
          minHeight: 56,
        })}
      >
        <T accessibilityRole="header" style={{ flexShrink: 1 }} variant="bodyStrong">
          {title}
        </T>
        <T style={{ flex: 1, textAlign: 'right' }} variant="meta">
          {summary ?? ''}
        </T>
        <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
          <Icon name="chevron-down" size={20} tone={color.muted} />
        </View>
      </Pressable>
      {expanded ? <View style={{ gap: space[3], paddingBottom: space[4], paddingTop: space[1] }}>{children}</View> : null}
    </View>
  )
}

// ---------- buttons (DESIGN.md §7.3) ----------

type ButtonVariant = 'primary' | 'secondary' | 'text' | 'destructive'

/**
 * Primary (pencil; at most one per screen), Secondary (ink on paper, `lineStrong` outline), Text (ink, underlined),
 * Destructive (Secondary with a `down` label and outline). 48 dp tall, 56 for a screen's one main action. Radius md.
 * Loading keeps the label and width; a spinner replaces the icon and the button is disabled and announced as busy.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'default',
  icon,
  disabled,
  loading,
  accessibilityHint,
  style,
}: {
  label: string
  onPress: () => void
  variant?: ButtonVariant
  size?: 'default' | 'large'
  icon?: IconName
  disabled?: boolean
  loading?: boolean
  accessibilityHint?: string
  style?: ViewStyle
}) {
  const off = disabled || loading
  const fg = off
    ? color.muted
    : variant === 'primary'
      ? color.onPencil
      : variant === 'destructive'
        ? color.down
        : color.ink
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          backgroundColor:
            variant === 'primary'
              ? off
                ? color.paperSunk
                : pressed
                  ? color.pencilPressed
                  : color.pencil
              : pressed
                ? variant === 'destructive'
                  ? color.dangerTint
                  : color.paperSunk
                : variant === 'text'
                  ? 'transparent'
                  : color.paper,
          borderColor:
            variant === 'secondary' ? (off ? color.line : color.lineStrong) : variant === 'destructive' ? (off ? color.line : color.down) : 'transparent',
          borderRadius: radius.md,
          borderWidth: variant === 'secondary' || variant === 'destructive' ? 1 : 0,
          flexDirection: 'row',
          gap: 10,
          justifyContent: 'center',
          minHeight: size === 'large' ? 56 : MIN_TOUCH,
          paddingHorizontal: variant === 'text' ? space[3] : size === 'large' ? 28 : space.gutter,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} size={20} /> : icon ? <Icon name={icon} size={20} tone={fg} /> : null}
      <T
        style={variant === 'text' && !off ? { textDecorationLine: 'underline' } : undefined}
        tone={fg}
        variant="button"
      >
        {label}
      </T>
    </Pressable>
  )
}

// ---------- controls (DESIGN.md §7.4, §7.5) ----------

/**
 * A filter chip. Always a control: a label that cannot be pressed is plain `meta` text. 36 dp visual inside a 48 dp
 * target, radius sm. Unselected: paper with a `lineStrong` outline. Selected: ink fill, paper label, weight 600.
 */
export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string
  selected?: boolean
  onPress: () => void
  accessibilityLabel?: string
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ justifyContent: 'center', minHeight: MIN_TOUCH }}
    >
      {({ pressed }) => (
        <View
          style={{
            alignItems: 'center',
            backgroundColor: selected ? color.ink : pressed ? color.paperSunk : color.paper,
            borderColor: selected ? color.ink : color.lineStrong,
            borderRadius: radius.sm,
            borderWidth: 1,
            height: 36,
            justifyContent: 'center',
            paddingHorizontal: 14,
          }}
        >
          <T
            style={{ fontFamily: selected ? font.sansSemibold : font.sansMedium, fontSize: 14, lineHeight: 20 }}
            tone={selected ? color.paper : color.ink}
          >
            {label}
          </T>
        </View>
      )}
    </Pressable>
  )
}

/** Two or three views of the same thing. 48 dp, `lineStrong` outline, radius sm; the selected segment is ink. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { key: K; label: string }[]
  value: K
  onChange: (k: K) => void
  accessibilityLabel: string
}) {
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="tablist"
      style={{
        borderColor: color.lineStrong,
        borderRadius: radius.sm,
        borderWidth: 1,
        flexDirection: 'row',
        overflow: 'hidden',
      }}
    >
      {options.map((o) => {
        const active = o.key === value
        return (
          <Pressable
            accessibilityLabel={o.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            key={o.key}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: active ? color.ink : pressed ? color.paperSunk : color.paper,
              flex: 1,
              justifyContent: 'center',
              // The outline's 1 dp on each side is inside the 48 dp target.
              minHeight: MIN_TOUCH - 2,
              paddingHorizontal: 10,
            })}
          >
            <T
              style={{ fontFamily: active ? font.sansSemibold : font.sansMedium, fontSize: 15, lineHeight: 20 }}
              tone={active ? color.paper : color.ink}
            >
              {o.label}
            </T>
          </Pressable>
        )
      })}
    </View>
  )
}

// ---------- status (DESIGN.md §7.12, §7.16, §9) ----------

/**
 * When the data is from. `clock` and "Hourly close 05:00 UTC" in muted meta; when stale, `triangle-alert` in warn and
 * words that say so. No pulsing dot.
 */
export function Freshness({ text, stale }: { text: string; stale?: boolean }) {
  const tone = stale ? color.warn : color.muted
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
      <Icon name={stale ? 'triangle-alert' : 'clock'} size={16} tone={tone} />
      <T tone={tone} variant="meta">
        {text}
      </T>
    </View>
  )
}

/**
 * The system speaking: a warning (stale data, offline, a feature that is off) or an error (something failed). Never
 * pencil. Radius md, 16 dp padding, icon 20, text in `note` with the first sentence in weight 600. Optional one Text
 * button below.
 */
export function Banner({
  kind,
  title,
  body,
  action,
}: {
  kind: 'warning' | 'error'
  title: string
  body?: string
  action?: ReactNode
}) {
  const p = kind === 'warning' ? { bg: color.warnTint, fg: color.warn, icon: 'triangle-alert' as const } : { bg: color.dangerTint, fg: color.down, icon: 'circle-alert' as const }
  return (
    <View
      accessibilityRole="alert"
      style={{ backgroundColor: p.bg, borderRadius: radius.md, gap: space[2], padding: space[4] }}
    >
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ paddingTop: 1 }}>
          <Icon name={p.icon} size={20} tone={p.fg} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontFamily: font.sansSemibold }} tone={p.fg} variant="note">
            {title}
          </T>
          {body ? (
            <T tone={p.fg} variant="note">
              {body}
            </T>
          ) : null}
        </View>
      </View>
      {action ? <View style={{ marginLeft: 32 }}>{action}</View> : null}
    </View>
  )
}

/**
 * The old Notice, split as DESIGN.md §13.3 says: a warning or danger tone is a Banner; neutral information is plain
 * text on the page, with its icon in ink and no box. A finding (our verdict) is a Note, not a Notice.
 */
export function Notice({
  icon,
  title,
  body,
  tone = 'neutral',
  action,
}: {
  icon: IconName
  title: string
  body?: string
  tone?: 'neutral' | 'warning' | 'danger'
  action?: ReactNode
}) {
  if (tone !== 'neutral') return <Banner action={action} body={body} kind={tone === 'warning' ? 'warning' : 'error'} title={title} />
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ paddingTop: 2 }}>
          <Icon name={icon} size={20} tone={color.ink} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bodyStrong">{title}</T>
          {body ? <T variant="note">{body}</T> : null}
        </View>
      </View>
      {action ? <View style={{ marginLeft: 32 }}>{action}</View> : null}
    </View>
  )
}

/** First-load placeholder in the shape of what it stands for. `paperSunk`, radius 4, no shimmer. */
export function Skeleton({ height, style }: { height: number; style?: ViewStyle }) {
  return <View accessibilityLabel="Loading" style={[{ backgroundColor: color.paperSunk, borderRadius: 4, height }, style]} />
}

// ---------- layout (DESIGN.md §7.8) ----------

/**
 * The top app bar of a tab root: 56 dp, the title in `screenTitle` at the gutter, an optional status at the right
 * (for example the freshness line). Paper, no hairline, no gradient.
 */
export function AppBar({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: space[3],
        justifyContent: 'space-between',
        minHeight: 56,
      }}
    >
      <T accessibilityRole="header" style={{ flexShrink: 1 }} variant="screenTitle">
        {title}
      </T>
      {right}
    </View>
  )
}

/** A heading inside a screen. One ink line in `bodyStrong`; an accent is plain continuation text. */
export function SectionHead({ title, accent, right }: { title: string; accent?: string; right?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between', marginTop: 8 }}>
      <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
        {title}
        {accent ? ` ${accent}` : null}
      </T>
      {right}
    </View>
  )
}

export function Screen({
  children,
  header,
  refreshControl,
  scrollRef,
  footer,
  onMetrics,
  gap = space[5],
}: {
  children: ReactNode
  header?: ReactNode
  refreshControl?: ComponentProps<typeof ScrollView>['refreshControl']
  /** Lets a screen scroll itself (for example to an order panel). */
  scrollRef?: RefObject<ScrollHandle | null>
  /**
   * A bar pinned over the bottom of the screen, above the tab bar (for example a primary action). It overlays the
   * scroll view, which gets matching bottom padding, so hiding the bar (opacity) never changes the layout.
   */
  footer?: ReactNode
  /** Scroll offset, scroll viewport height and the footer's height, whenever any of them changes. */
  onMetrics?: (m: { scrollY: number; viewportH: number; footerH: number }) => void
  /** Space between the screen's blocks. */
  gap?: number
}) {
  const insets = useSafeAreaInsets()
  // A nested screen sits under the native stack header (§7.8), which already covers the status bar.
  const underHeader = useContext(HeaderShownContext)
  const top = underHeader ? 0 : insets.top
  const [footerH, setFooterH] = useState(0)
  const m = useRef({ footerH: 0, scrollY: 0, viewportH: 0 })
  const report = (patch: Partial<typeof m.current>) => {
    m.current = { ...m.current, ...patch }
    onMetrics?.(m.current)
  }
  return (
    <View style={{ backgroundColor: color.paper, flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap,
          // The footer's height counts only while there is a footer, so removing it gives the normal padding back.
          paddingBottom: 32 + (footer ? footerH : 0), // space[8]
          paddingHorizontal: space.gutter,
          paddingTop: underHeader ? space[2] : insets.top,
        }}
        onLayout={onMetrics ? (e) => report({ viewportH: e.nativeEvent.layout.height }) : undefined}
        onScroll={
          onMetrics
            ? (e) =>
                report({
                  scrollY: e.nativeEvent.contentOffset.y,
                  viewportH: e.nativeEvent.layoutMeasurement.height,
                })
            : undefined
        }
        ref={scrollRef}
        refreshControl={refreshControl}
        scrollEventThrottle={32}
      >
        {header}
        {children}
      </ScrollView>
      {footer ? (
        <View
          onLayout={(e) => {
            setFooterH(e.nativeEvent.layout.height)
            report({ footerH: e.nativeEvent.layout.height })
          }}
          // The wrapper itself takes no touches, only the footer's own children do, so a hidden footer lets taps and
          // drags through to the scroll content under it (T-A5-16).
          pointerEvents="box-none"
          style={{ bottom: 0, left: 0, position: 'absolute', right: 0 }}
        >
          {footer}
        </View>
      ) : null}
      {/* Opaque status-bar strip in paper, so scrolled content never shows behind the system icons (T-DT-05 A-22). */}
      <View
        pointerEvents="none"
        style={{ backgroundColor: STATUS_SCRIM, height: top, left: 0, position: 'absolute', right: 0, top: 0 }}
      />
    </View>
  )
}

/**
 * A list row (DESIGN.md §7.6): at least 56 dp, an optional 24 dp ink icon with no tile, the title in `bodyStrong`, an
 * optional second line in muted `note`, and at the right a value, a chevron or a switch. Pressed: `paperSunk`.
 */
export function Row({
  icon,
  label,
  detail,
  onPress,
  right,
}: {
  icon?: IconName
  label: string
  detail?: string
  onPress?: () => void
  right?: ReactNode
}) {
  const body = (pressed: boolean) => (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: pressed ? color.paperSunk : 'transparent',
        flexDirection: 'row',
        gap: space[4],
        minHeight: 56,
        paddingVertical: space[2],
      }}
    >
      {icon ? <Icon name={icon} size={24} tone={color.ink} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{label}</T>
        {detail ? (
          <T tone={color.muted} variant="note">
            {detail}
          </T>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" size={20} tone={color.muted} /> : null)}
    </View>
  )
  if (!onPress) return body(false)
  return (
    <Pressable
      accessibilityHint={detail}
      accessibilityLabel={label}
      accessibilityRole="button"
      android_ripple={RIPPLE}
      onPress={onPress}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  )
}

/** One `line` hairline. Decoration only. */
export function Divider() {
  return <View style={{ backgroundColor: color.line, height: 1 }} />
}

/**
 * CoinGecko attribution at the foot of every screen that shows prices (DESIGN.md §7.17): "Data provided by CoinGecko"
 * as a Text button with `external-link`, 48 dp target.
 */
export function Attribution({ text = 'Data provided by CoinGecko', url = 'https://www.coingecko.com/en/api' }) {
  return (
    <Pressable
      accessibilityHint="Opens coingecko.com in the browser"
      accessibilityLabel={text}
      accessibilityRole="link"
      android_ripple={RIPPLE}
      onPress={() => void Linking.openURL(url)}
      style={{ alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 6, minHeight: MIN_TOUCH }}
    >
      <T style={{ textDecorationLine: 'underline' }} tone={color.ink} variant="meta">
        {text}
      </T>
      <Icon name="external-link" size={16} tone={color.ink} />
    </Pressable>
  )
}
