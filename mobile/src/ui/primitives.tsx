import { type ComponentProps, type ComponentRef, type ReactNode, type RefObject, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, View, type ViewStyle } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { color, radius, shadow, space } from '@/theme/tokens'
import { DISCLOSURE_OPEN_BY_DEFAULT, disclosureA11yState, nextExpanded } from '@/ui/disclosure'
import { Gradient } from '@/ui/gradient'
import { LUCIDE, type LucideName } from '@/ui/icons.generated'
import { T } from '@/ui/text'

export type IconName = LucideName
/** What a ref to the screen's scroll view holds (scrollTo and friends). */
export type ScrollHandle = ComponentRef<typeof ScrollView>

// Lucide (ISC), vendored. Stroke 1.6 on the 24-unit grid with round caps, as the landing's `.ic` icons;
// small icons get 2.0 like the landing's 12px hypothesis icons.
export function Icon({ name, size = 18, tone = color.ink }: { name: IconName; size?: number; tone?: string }) {
  const sw = size <= 13 ? 2 : 1.6
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${tone}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${LUCIDE[name]}</svg>`
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }}>
      <SvgXml height={size} width={size} xml={xml} />
    </View>
  )
}

// ---------- surfaces ----------

export function Card({
  children,
  style,
  tone = 'white',
  dashed,
}: {
  children: ReactNode
  style?: ViewStyle
  tone?: 'white' | 'tint' | 'mint'
  dashed?: boolean
}) {
  return (
    <View
      style={[
        {
          backgroundColor: tone === 'white' ? color.white : tone === 'mint' ? color.mint100 : color.page,
          borderColor: dashed ? 'rgba(196,113,18,0.45)' : color.hairline,
          borderRadius: radius.card,
          borderStyle: dashed ? 'dashed' : 'solid',
          borderWidth: 1,
          gap: 12,
          padding: space.cardPad,
        },
        tone === 'white' && !dashed ? shadow.card : null,
        style,
      ]}
    >
      {children}
    </View>
  )
}

export function PressableCard({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
}: {
  children: ReactNode
  onPress: () => void
  accessibilityLabel: string
  accessibilityHint?: string
  style?: ViewStyle
}) {
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      android_ripple={{ borderless: false, color: 'rgba(14,92,72,0.06)', foreground: true }}
      onPress={onPress}
      style={({ pressed }) => [{ borderRadius: radius.card, opacity: pressed ? 0.94 : 1, overflow: 'hidden' }]}
    >
      <Card style={style}>{children}</Card>
    </Pressable>
  )
}

/**
 * A card that is one row until tapped: title, an optional one-line summary on the right, and a chevron. Closed by default
 * (T-A5-18). The open/closed rule is in ui/disclosure.ts.
 */
export function Disclosure({
  title,
  summary,
  children,
  defaultOpen = DISCLOSURE_OPEN_BY_DEFAULT,
  flat,
}: {
  title: string
  summary?: string
  children: ReactNode
  defaultOpen?: boolean
  /** No card of its own, for use inside a card. */
  flat?: boolean
}) {
  const [expanded, setExpanded] = useState(defaultOpen)
  const Box = flat ? View : Card
  return (
    <Box style={flat ? undefined : { gap: 0, paddingVertical: 4 }}>
      <Pressable
        accessibilityLabel={summary ? `${title}, ${summary}` : title}
        accessibilityRole="button"
        accessibilityState={disclosureA11yState(expanded)}
        android_ripple={{ borderless: false, color: 'rgba(14,92,72,0.06)' }}
        onPress={() => setExpanded((e) => nextExpanded(e))}
        style={{ alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 48 }}
      >
        <T accessibilityRole="header" style={{ flexShrink: 0 }} variant="bodyStrong">
          {title}
        </T>
        <T style={{ flex: 1, textAlign: 'right' }} variant="small">
          {summary ?? ''}
        </T>
        <View style={{ transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}>
          <Icon name="chevron-right" size={18} tone={color.inkMuted} />
        </View>
      </Pressable>
      {expanded ? <View style={{ gap: 12, paddingBottom: 12, paddingTop: 4 }}>{children}</View> : null}
    </Box>
  )
}

export function IconTile({ label, icon, size = 40 }: { label?: string; icon?: IconName; size?: number }) {
  return (
    <View
      style={{
        alignItems: 'center',
        borderRadius: size * 0.3,
        height: size,
        justifyContent: 'center',
        overflow: 'hidden',
        width: size,
      }}
    >
      <Gradient name="tile" radius={size * 0.3} />
      {icon ? (
        <Icon name={icon} size={size * 0.48} tone="#fff" />
      ) : (
        <T variant="cardTitle" style={{ fontSize: size * 0.42, lineHeight: size * 0.5 }} tone="#fff">
          {label}
        </T>
      )}
    </View>
  )
}

// ---------- buttons ----------

type ButtonVariant = 'primary' | 'dark' | 'light' | 'ghost'

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  accessibilityHint,
  style,
}: {
  label: string
  onPress: () => void
  variant?: ButtonVariant
  icon?: IconName
  disabled?: boolean
  loading?: boolean
  accessibilityHint?: string
  style?: ViewStyle
}) {
  const fg = variant === 'primary' || variant === 'dark' ? '#fff' : color.ink
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          // solid base under the gradient so Android elevation draws a proper pill shadow
          backgroundColor:
            variant === 'light'
              ? color.white
              : variant === 'ghost'
                ? 'transparent'
                : variant === 'primary'
                  ? color.brand700
                  : '#0B1A16',
          borderColor: variant === 'light' ? color.hairlineStrong : 'transparent',
          borderRadius: radius.pill,
          borderWidth: variant === 'light' ? 1 : 0,
          flexDirection: 'row',
          gap: 8,
          justifyContent: 'center',
          minHeight: 50,
          opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
          paddingHorizontal: 22,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        variant === 'primary' ? shadow.button : null,
        style,
      ]}
    >
      {variant === 'primary' ? <Gradient name="button" radius={radius.pill} /> : null}
      {variant === 'dark' ? <Gradient name="buttonDark" radius={radius.pill} /> : null}
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={17} tone={fg} /> : null}
      <T variant="button" tone={fg}>
        {label}
      </T>
    </Pressable>
  )
}

// ---------- chips, tags, badges ----------

export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string
  selected?: boolean
  onPress?: () => void
  accessibilityLabel?: string
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { selected } : undefined}
      disabled={!onPress}
      hitSlop={6}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: selected ? color.ink : color.grey50,
        borderRadius: radius.pill,
        justifyContent: 'center',
        minHeight: 36,
        paddingHorizontal: 14,
      }}
    >
      <T variant="small" tone={selected ? '#fff' : color.ink}>
        {label}
      </T>
    </Pressable>
  )
}

// Amber tag used on the landing for "Illustrative"; here it marks fixture/placeholder content.
export function Tag({ label, tone = 'amber' }: { label: string; tone?: 'amber' | 'mint' | 'grey' | 'coral' }) {
  const palette = {
    amber: { bg: color.amberTint, border: 'rgba(196,113,18,0.22)', fg: color.amberInk },
    coral: { bg: color.coralTint, border: 'rgba(168,50,31,0.18)', fg: color.coralInk },
    grey: { bg: color.grey50, border: color.hairline, fg: color.inkMuted },
    mint: { bg: color.mint100, border: 'rgba(14,92,72,0.12)', fg: color.brand },
  }[tone]
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderRadius: radius.pill,
        borderWidth: 1,
        paddingHorizontal: 8,
        paddingVertical: 3,
      }}
    >
      <T
        maxFontSizeMultiplier={1.3}
        variant="eyebrow"
        style={{ fontSize: 9.5, letterSpacing: 0.76, lineHeight: 12 }}
        tone={palette.fg}
      >
        {label}
      </T>
    </View>
  )
}

export function LiveDot({ stale }: { stale?: boolean }) {
  return (
    <View
      style={{
        backgroundColor: stale ? color.amber : color.live,
        borderColor: stale ? 'rgba(255,184,107,0.3)' : color.liveRing,
        borderRadius: 6,
        borderWidth: 3,
        height: 12,
        width: 12,
      }}
    />
  )
}

// Pill label. Sentence case, not mono uppercase: that style is kept for data captions (pair, time, market), not for
// section chrome (T-A5-12 copy rules).
export function Eyebrow({ label, dot, onDark }: { label: string; dot?: boolean; onDark?: boolean }) {
  return (
    <View
      style={{
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: onDark ? 'rgba(255,255,255,0.12)' : color.white,
        borderColor: onDark ? 'rgba(255,255,255,0.18)' : 'rgba(14,92,72,0.08)',
        borderRadius: radius.pill,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
      }}
    >
      {dot ? <LiveDot /> : null}
      <T variant="small" tone={onDark ? '#fff' : color.brand}>
        {label}
      </T>
    </View>
  )
}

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
      style={{ backgroundColor: color.grey50, borderRadius: radius.pill, flexDirection: 'row', gap: 4, padding: 4 }}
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
            style={[
              {
                alignItems: 'center',
                backgroundColor: active ? color.white : 'transparent',
                borderRadius: radius.pill,
                flex: 1,
                justifyContent: 'center',
                minHeight: 40,
                paddingHorizontal: 10,
              },
              active ? shadow.card : null,
            ]}
          >
            <T variant="small" tone={active ? color.ink : color.inkMuted}>
              {o.label}
            </T>
          </Pressable>
        )
      })}
    </View>
  )
}

// ---------- layout ----------

export function Screen({
  children,
  header,
  refreshControl,
  scrollRef,
  footer,
  onMetrics,
  tint = true,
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
  tint?: boolean
}) {
  const insets = useSafeAreaInsets()
  const [footerH, setFooterH] = useState(0)
  const m = useRef({ footerH: 0, scrollY: 0, viewportH: 0 })
  const report = (patch: Partial<typeof m.current>) => {
    m.current = { ...m.current, ...patch }
    onMetrics?.(m.current)
  }
  return (
    <View style={{ backgroundColor: color.white, flex: 1 }}>
      {tint ? <Gradient name="page" style={{ bottom: undefined, height: 360 }} /> : null}
      <ScrollView
        contentContainerStyle={{
          gap: 18,
          // The footer's height counts only while there is a footer, so removing it gives the normal padding back.
          paddingBottom: 32 + (footer ? footerH : 0),
          paddingHorizontal: space.gutter,
          paddingTop: insets.top + 12,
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
      {/* status-bar scrim so scrolled content never sits under the system icons */}
      <View
        pointerEvents="none"
        style={{
          backgroundColor: 'rgba(255,255,255,0.94)',
          height: insets.top,
          left: 0,
          position: 'absolute',
          right: 0,
          top: 0,
        }}
      />
    </View>
  )
}

export function PageHeader({ kicker, title, right }: { kicker?: string; title: string; right?: ReactNode }) {
  return (
    <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: 12, justifyContent: 'space-between' }}>
      <View style={{ flex: 1, gap: 2 }}>
        {kicker ? <T variant="small">{kicker}</T> : null}
        <T accessibilityRole="header" variant="display">
          {title}
        </T>
      </View>
      {right}
    </View>
  )
}

export function SectionHead({ title, accent, right }: { title: string; accent?: string; right?: ReactNode }) {
  return (
    <View
      style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between', marginTop: 8 }}
    >
      <T
        accessibilityRole="header"
        variant="title"
        style={{ flex: 1, fontSize: 22, lineHeight: 26 }}
        tone={color.inkMuted}
      >
        {title}
        {accent ? (
          <T variant="serif" style={{ fontSize: 24, lineHeight: 26 }}>
            {` ${accent}`}
          </T>
        ) : null}
      </T>
      {right}
    </View>
  )
}

export function Row({
  icon,
  label,
  detail,
  onPress,
  right,
}: {
  icon: IconName
  label: string
  detail?: string
  onPress?: () => void
  right?: ReactNode
}) {
  const body = (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14, minHeight: 56, paddingVertical: 8 }}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: color.mint100,
          borderRadius: radius.tile,
          height: 36,
          justifyContent: 'center',
          width: 36,
        }}
      >
        <Icon name={icon} size={17} tone={color.brand} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{label}</T>
        {detail ? <T variant="small">{detail}</T> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" size={18} tone={color.inkMuted} /> : null)}
    </View>
  )
  if (!onPress) return body
  return (
    <Pressable
      accessibilityHint={detail}
      accessibilityLabel={label}
      accessibilityRole="button"
      android_ripple={{ color: 'rgba(14,92,72,0.06)' }}
      onPress={onPress}
    >
      {body}
    </Pressable>
  )
}

export function Divider() {
  return <View style={{ backgroundColor: color.hairline, height: 1 }} />
}

// CoinGecko attribution required next to displayed data (attribution guide). Text link, no logo.
export function Attribution({ text = 'Data provided by CoinGecko', url = 'https://www.coingecko.com/en/api' }) {
  return (
    <Pressable
      accessibilityHint="Opens coingecko.com in the browser"
      accessibilityLabel={text}
      accessibilityRole="link"
      hitSlop={8}
      onPress={() => void Linking.openURL(url)}
      style={{ alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 6, minHeight: 32 }}
    >
      <T variant="micro" style={{ textDecorationLine: 'underline' }} tone={color.inkMuted}>
        {text}
      </T>
      <Icon name="external-link" size={11} tone={color.inkMuted} />
    </Pressable>
  )
}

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
  const p = {
    danger: { bg: color.coralTint, fg: color.coralInk },
    neutral: { bg: color.page, fg: color.brand },
    warning: { bg: color.amberTint, fg: color.amberInk },
  }[tone]
  return (
    <View
      accessibilityRole={tone === 'neutral' ? undefined : 'alert'}
      style={{
        backgroundColor: p.bg,
        borderColor: color.hairline,
        borderRadius: radius.cardSmall,
        borderWidth: 1,
        gap: 10,
        padding: 14,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ paddingTop: 2 }}>
          <Icon name={icon} size={17} tone={p.fg} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="bodyStrong" tone={tone === 'neutral' ? color.ink : p.fg}>
            {title}
          </T>
          {body ? <T variant="small">{body}</T> : null}
        </View>
      </View>
      {action}
    </View>
  )
}

export function Skeleton({ height, style }: { height: number; style?: ViewStyle }) {
  return (
    <View
      accessibilityLabel="Loading"
      style={[{ backgroundColor: color.grey50, borderRadius: radius.cardSmall, height }, style]}
    />
  )
}
