import { router } from 'expo-router'
import { HeaderShownContext } from 'expo-router/react-navigation'
import {
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
  type RefObject,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native'
import { SvgXml } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { bellLabel } from '@/features/notifications/events'
import { useUnreadNotices } from '@/features/notifications/store'
import { color, font, radius, space } from '@/theme/tokens'
import { DISCLOSURE_OPEN_BY_DEFAULT, disclosureA11yState, nextExpanded } from '@/ui/disclosure'
import { Wash } from '@/ui/gradient'
import { usePressScale } from '@/ui/motion'
import { LUCIDE, type LucideName } from '@/ui/icons.generated'
import { MIN_TOUCH, STATUS_SCRIM } from '@/ui/shared-sizes'
import { TabIcon, useTabBarSpace } from '@/ui/tab-bar'
import { NARROW_DP, T } from '@/ui/text'

// The primitives of the simple screens in the green look (SIMPLE_CHANGES.md §1.6). There is no card: content is a row or
// a section on the page, separated by space or one `line` hairline. Controls (buttons, chips, the segmented control) are
// pills. The one gradient is the wash at the top of `Screen`; there are no shadows.

export type IconName = LucideName
/** What a ref to the screen's scroll view holds (scrollTo and friends). */
export type ScrollHandle = ComponentRef<typeof ScrollView>

/** The ripple and pressed fill of anything pressable (DESIGN.md §7.2, §7.6). */
const RIPPLE = { borderless: false, color: color.line, foreground: true } as const

// ---------- icons (DESIGN.md §6.1) ----------

/**
 * A Lucide icon (ISC, vendored). Sizes 16, 18, 20 and 24; stroke 2; the active navigation item 2.5. Icons take the colour of the text beside them and are hidden from screen readers: the words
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

// ---------- the panel after a challenge answer, and the grade line ----------

/**
 * The Note keeps one use: the panel after a challenge answer (SIMPLE_CHANGES.md §1.6, §3.2). `brandTint` fill,
 * `radius.lg`, 20 dp padding, no mark. Title in `verdict`, coloured `brand`; one sentence in `body`, `ink`; an optional
 * second in `note`, `inkSoft`; then the optional action (the Primary button). It looks the same whatever the result.
 */
export function Note({
  title,
  children,
  aside,
  action,
}: {
  title: string
  /** The one sentence, in `body`. */
  children?: ReactNode
  /** One more sentence, in `note`, `inkSoft`. */
  aside?: string
  action?: ReactNode
}) {
  return (
    <View style={{ backgroundColor: color.brandTint, borderRadius: radius.lg, gap: space[2], padding: space[5] }}>
      <T accessibilityRole="header" tone={color.brand} variant="verdict">
        {title}
      </T>
      {typeof children === 'string' ? <T variant="body">{children}</T> : children}
      {aside ? (
        <T tone={color.inkSoft} variant="note">
          {aside}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: space[2] }}>{action}</View> : null}
    </View>
  )
}

/**
 * The grade, as one line (SIMPLE_CHANGES.md §1.6): an 18 dp icon, 6 dp, then the words in `noteStrong`. Both `ink`.
 * No fill, outline or pill. The words are one accessible string. 14 / 20 below 380 dp; where it wraps, it wraps.
 */
export function GradeLine({ icon, text, style }: { icon: IconName; text: string; style?: ViewStyle }) {
  const { width } = useWindowDimensions()
  const narrow = width < NARROW_DP
  return (
    <View
      accessibilityLabel={`Evidence grade: ${text}`}
      accessible
      style={[{ alignItems: 'flex-start', flexDirection: 'row', gap: 6 }, style]}
    >
      <View style={{ paddingTop: 1 }}>
        <Icon name={icon} size={18} tone={color.ink} />
      </View>
      <T style={[{ flexShrink: 1 }, narrow ? { fontSize: 14, lineHeight: 20 } : null]} variant="noteStrong">
        {text}
      </T>
    </View>
  )
}

// ---------- surfaces ----------

/**
 * A group of related content on the page: no box, no radius, no shadow. One `line` hairline above it separates it
 * from what comes before (DESIGN.md §4.4 level 0). Replaces the retired Card.
 */
export function Section({
  children,
  style,
  divided = true,
}: {
  children: ReactNode
  style?: ViewStyle
  divided?: boolean
}) {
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
 * A full-width pressable row on the page (the signal row, SIMPLE_CHANGES.md §2.1): 16 dp above and below, 20 at the
 * sides, one hairline under it, transparent over the wash, `paperSunk` and the ripple when pressed. Place it with `bleed` inside a Screen so the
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
          backgroundColor: pressed ? color.paperSunk : 'transparent',
          borderBottomColor: color.line,
          borderBottomWidth: 1,
          paddingBottom: space[4],
          paddingHorizontal: space.gutter,
          paddingTop: space[4],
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
          <Icon name="chevron-down" size={20} tone={color.lineStrong} />
        </View>
      </Pressable>
      {expanded ? (
        <View style={{ gap: space[3], paddingBottom: space[4], paddingTop: space[1] }}>{children}</View>
      ) : null}
    </View>
  )
}

// ---------- buttons (DESIGN.md §7.3) ----------

type ButtonVariant = 'primary' | 'secondary' | 'choice' | 'text' | 'destructive'

/**
 * Pills, flat, no shadow (SIMPLE_CHANGES.md §1.6). Primary: `brand` fill, `onBrand` label, at most one on screen.
 * Secondary: `paperSunk` fill, `ink` label, no outline. Choice: `paper` fill, 2 dp `lineStrong` outline, `ink` label,
 * only for "Up" and "Down", which must look equal. Text: `brand` label, weight 600, no underline. Destructive: a
 * `down` label and outline. 48 dp tall, 56 for a screen's one main action.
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
  const press = usePressScale()
  const fg = off
    ? color.muted
    : variant === 'primary'
      ? color.onBrand
      : variant === 'destructive'
        ? color.down
        : variant === 'text'
          ? color.brand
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
                  ? color.brandPressed
                  : color.brand
              : pressed
                ? variant === 'destructive'
                  ? color.dangerTint
                  : variant === 'secondary'
                    ? color.line
                    : color.paperSunk
                : variant === 'text'
                  ? 'transparent'
                  : variant === 'secondary'
                    ? color.paperSunk
                    : color.paper,
          borderColor:
            variant === 'choice'
              ? off
                ? color.line
                : color.lineStrong
              : variant === 'destructive'
                ? off
                  ? color.line
                  : color.down
                : 'transparent',
          borderRadius: radius.full,
          borderWidth: variant === 'choice' ? 2 : variant === 'destructive' ? 1 : 0,
          flexDirection: 'row',
          gap: 10,
          justifyContent: 'center',
          minHeight: size === 'large' ? 56 : MIN_TOUCH,
          paddingHorizontal: variant === 'text' ? space[3] : size === 'large' ? 28 : space.gutter,
        },
        style,
        // T-PD-25: a pressed button shrinks to 0.98; not with reduce motion. A text button is a link and stays still.
        variant === 'text' ? null : press(pressed),
      ]}
    >
      {loading ? <ActivityIndicator color={fg} size={20} /> : icon ? <Icon name={icon} size={20} tone={fg} /> : null}
      <T tone={fg} variant="button">
        {label}
      </T>
    </Pressable>
  )
}

// ---------- controls (DESIGN.md §7.4, §7.5) ----------

/**
 * A filter chip. Always a control: a label that cannot be pressed is plain `meta` text. A 36 dp pill inside a 48 dp
 * target. Unselected: `paperSunk` fill, no outline, `ink` label 500. Selected: `ink` fill, `paper` label. On a
 * `paperSunk` page (`onSunk`, Discover) the unselected fill is `paper`, so the chip still shows.
 */
export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
  onSunk = false,
}: {
  label: string
  selected?: boolean
  onPress: () => void
  accessibilityLabel?: string
  onSunk?: boolean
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
            backgroundColor: selected ? color.ink : pressed ? color.line : onSunk ? color.paper : color.paperSunk,
            borderRadius: radius.full,
            height: 36,
            justifyContent: 'center',
            paddingHorizontal: space[4],
          }}
        >
          <T
            style={{ fontFamily: font.sansMedium, fontSize: 15, lineHeight: 20 }}
            tone={selected ? color.paper : color.ink}
          >
            {label}
          </T>
        </View>
      )}
    </Pressable>
  )
}

/**
 * Two or three views of the same thing. A pill track in `paperSunk`, 48 dp tall. The selected segment is a `paper` pill
 * with an `ink` label 600; the others have an `inkSoft` label 500. No outline, no shadow. Each option is itself a 48 dp
 * target (the 4 dp inset is inside it, T-PD-08 B6) and is named with its group: "Any time, Solana hours".
 */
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
        backgroundColor: color.paperSunk,
        borderRadius: radius.full,
        flexDirection: 'row',
        minHeight: MIN_TOUCH,
      }}
    >
      {options.map((o) => {
        const active = o.key === value
        return (
          <Pressable
            accessibilityLabel={`${o.label}, ${accessibilityLabel}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            key={o.key}
            onPress={() => onChange(o.key)}
            style={{ flex: 1, minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, padding: space[1] }}
          >
            {({ pressed }) => (
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: active ? color.paper : pressed ? color.line : 'transparent',
                  borderRadius: radius.full,
                  flex: 1,
                  justifyContent: 'center',
                  paddingHorizontal: 10,
                }}
              >
                <T
                  style={{ fontFamily: active ? font.sansSemibold : font.sansMedium, fontSize: 15, lineHeight: 20 }}
                  tone={active ? color.ink : color.inkSoft}
                >
                  {o.label}
                </T>
              </View>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

// ---------- status (DESIGN.md §7.12, §7.16, §9) ----------

/**
 * When the data is from: plain `meta` text, "Hourly close 06:00 UTC". Not a pill, no dot. When stale, `triangle-alert`
 * in warn and words that say so (unchanged).
 */
export function Freshness({ text, stale }: { text: string; stale?: boolean }) {
  const tone = stale ? color.warn : color.muted
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
      {stale ? <Icon name="triangle-alert" size={16} tone={tone} /> : null}
      <T tone={tone} variant="meta">
        {text}
      </T>
    </View>
  )
}

/**
 * The system speaking: a warning (stale data, offline, a feature that is off) or an error (something failed). Never
 * brand. Radius md, 16 dp padding, icon 20, text in `note` with the first sentence in weight 600. Optional one Text
 * button below. `card` gives it the radius of the cards around it (Discover, T-PD-23).
 */
export function Banner({
  kind,
  title,
  body,
  action,
  card = false,
}: {
  kind: 'warning' | 'error'
  title: string
  body?: string
  action?: ReactNode
  card?: boolean
}) {
  const p =
    kind === 'warning'
      ? { bg: color.warnTint, fg: color.warn, icon: 'triangle-alert' as const }
      : { bg: color.dangerTint, fg: color.down, icon: 'circle-alert' as const }
  return (
    <View
      accessibilityRole="alert"
      style={{ backgroundColor: p.bg, borderRadius: card ? radius.card : radius.md, gap: space[2], padding: space[4] }}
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
  card = false,
}: {
  icon: IconName
  title: string
  body?: string
  tone?: 'neutral' | 'warning' | 'danger'
  action?: ReactNode
  /** Passed to the Banner of a warning or danger tone. */
  card?: boolean
}) {
  if (tone !== 'neutral')
    return (
      <Banner action={action} body={body} card={card} kind={tone === 'warning' ? 'warning' : 'error'} title={title} />
    )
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
  return (
    <View accessibilityLabel="Loading" style={[{ backgroundColor: color.paperSunk, borderRadius: 4, height }, style]} />
  )
}

// ---------- layout (DESIGN.md §7.8) ----------

/** The visible circle of a circle button, inside its 48 dp target. */
export const CIRCLE_BUTTON_DP = 44
/** The name T-PD-23 gave it. */
export const PROFILE_BUTTON_DP = CIRCLE_BUTTON_DP

/**
 * A round icon button for a page header (T-PD-25): a circle of 44 dp in a 48 dp target. `brand` is the filled green
 * circle with an `onBrand` icon (the profile button). `tint` is the pale green circle with a `brand` icon (back, and
 * any second action beside the green one). Always named: `label` is what a screen reader says. Give `icon` (a Lucide
 * name) or a child icon of 22 dp. Pressed: a darker fill and the 0.98 scale.
 */
export function CircleButton({
  label,
  onPress,
  icon,
  children,
  tone = 'brand',
  accessibilityHint,
  testID,
  style,
}: {
  label: string
  onPress: () => void
  icon?: IconName
  children?: ReactNode
  tone?: 'brand' | 'tint'
  accessibilityHint?: string
  testID?: string
  style?: ViewStyle
}) {
  const press = usePressScale()
  const p =
    tone === 'brand'
      ? { bg: color.brand, down: color.brandPressed, fg: color.onBrand }
      : { bg: color.brandTint, down: color.line, fg: color.brand }
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={[{ alignItems: 'center', height: MIN_TOUCH, justifyContent: 'center', width: MIN_TOUCH }, style]}
      testID={testID}
    >
      {({ pressed }) => (
        <View
          style={[
            {
              alignItems: 'center',
              backgroundColor: pressed ? p.down : p.bg,
              borderRadius: radius.full,
              height: CIRCLE_BUTTON_DP,
              justifyContent: 'center',
              width: CIRCLE_BUTTON_DP,
            },
            press(pressed),
          ]}
        >
          {children ?? (icon ? <Icon name={icon} size={22} tone={p.fg} /> : null)}
        </View>
      )}
    </Pressable>
  )
}

/**
 * T-PD-26: the bell left of the profile button on each tab root: the `brand` circle button with `bell`, and a dot when
 * something is unread. Opens /notifications. The count comes from the notification store (no UI there, so no cycle).
 */
export function NotificationsButton() {
  const unread = useUnreadNotices()
  return (
    <CircleButton label={bellLabel(unread)} onPress={() => router.push('/notifications')} testID="notifications-button">
      <Icon name="bell" size={22} tone={color.onBrand} />
      {unread > 0 ? (
        <View
          style={{
            backgroundColor: color.down,
            borderColor: color.paper,
            borderRadius: radius.full,
            borderWidth: 2,
            height: 12,
            position: 'absolute',
            right: 8,
            top: 8,
            width: 12,
          }}
        />
      ) : null}
    </CircleButton>
  )
}

/**
 * T-PD-23: opens Profile from the root of each tab. The `brand` circle button with the person icon in `onBrand`.
 * Profile is a route of the tab navigator with no item on the bar, so back returns to the tab it was opened from.
 */
export function ProfileButton() {
  return (
    <CircleButton
      label="Profile"
      onPress={() => router.push('/profile')}
      style={{ marginRight: -2 }}
      testID="profile-button"
    >
      <TabIcon filled name="profile" size={22} tone={color.onBrand} />
    </CircleButton>
  )
}

/**
 * The back button of a page that draws its own header (Profile's root): the `tint` circle button with `arrow-left`.
 * Back goes to where the page was opened from; opened with nothing behind it (a link), it goes to Discover.
 */
export function BackButton() {
  return (
    <CircleButton
      icon="arrow-left"
      label="Back"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))}
      style={{ marginLeft: -2 }}
      testID="profile-back"
      tone="tint"
    />
  )
}

/**
 * The header of a page (T-PD-25): 56 dp, the large title in `screenTitle` at the left, and a slot at the right for one
 * or two circle buttons. `left` is for a back button before the title. `meta` is one small line under the title (a
 * freshness line, a journey number). Transparent over the page, no hairline.
 */
export function PageHeader({
  title,
  right,
  left,
  meta,
}: {
  title: string
  right?: ReactNode
  left?: ReactNode
  meta?: ReactNode
}) {
  return (
    <View>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2], minHeight: 56 }}>
        {left}
        <T accessibilityRole="header" style={{ flex: 1 }} variant="screenTitle">
          {title}
        </T>
        {right ? <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[1] }}>{right}</View> : null}
      </View>
      {meta}
    </View>
  )
}

/**
 * The header of a tab root: a `PageHeader` with the profile button at the top right (T-PD-23). Profile's own root
 * passes `back` and no profile button.
 */
export function AppBar({
  title,
  meta,
  profile = true,
  back = false,
}: {
  title: string
  meta?: ReactNode
  profile?: boolean
  back?: boolean
}) {
  return (
    <PageHeader
      left={back ? <BackButton /> : null}
      meta={meta}
      right={
        profile ? (
          <>
            <NotificationsButton />
            <ProfileButton />
          </>
        ) : null
      }
      title={title}
    />
  )
}

/**
 * A section heading ("Markets", "More", "About"): `meta`, weight 600, `muted`; 24 dp above, 4 dp below (SIMPLE_CHANGES.md
 * §1.6). The 24 above is this 4 plus the Screen's 20 dp gap; the 4 below is the gap of the View that groups the heading
 * with its rows. An accent is plain continuation text.
 */
export function SectionHead({
  title,
  accent,
  right,
  spoken,
}: {
  title: string
  accent?: string
  right?: ReactNode
  /** What a screen reader says when the visible title is abbreviated. */
  spoken?: string
}) {
  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: 10,
        justifyContent: 'space-between',
        marginTop: space[1],
      }}
    >
      <T
        accessibilityLabel={spoken}
        accessibilityRole="header"
        style={{ flex: 1, fontFamily: font.sansSemibold }}
        variant="meta"
      >
        {title}
        {accent ? ` ${accent}` : null}
      </T>
      {right}
    </View>
  )
}

/** Lets a block deep inside a `Screen` hand it a footer; null outside a `Screen`. */
const FooterSlot = createContext<((node: ReactNode) => void) | null>(null)

/**
 * Pins a screen's primary action above the floating tab bar, as `Screen`'s `footer` does ("Save plan"), from a form
 * nested inside the screen (the capital commitment sits inside Play and inside the journey screen). On the paper
 * background, with the gutter. Outside a `Screen` it renders in place.
 */
export function PinnedFooter({ children }: { children: ReactNode }) {
  const set = useContext(FooterSlot)
  const node = (
    <View
      style={{
        backgroundColor: color.paper,
        gap: space[2],
        paddingBottom: space[3],
        paddingHorizontal: space.gutter,
        paddingTop: space[3],
      }}
    >
      {children}
    </View>
  )
  useEffect(() => {
    set?.(node)
  })
  useEffect(() => () => set?.(null), [set])
  return set ? null : node
}

export function Screen({
  children,
  header,
  refreshControl,
  scrollRef,
  footer: footerProp,
  onMetrics,
  gap = space[5],
  surface = 'paper',
}: {
  children: ReactNode
  header?: ReactNode
  /**
   * `sunk` is the light neutral page that white cards stand on (Discover, T-PD-23): `paperSunk`, no wash. `paper` is
   * every other screen: white with the mint wash at the top.
   */
  surface?: 'paper' | 'sunk'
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
  // The floating tab bar (T-PD-11) overlays the bottom of every tab screen; 0 outside the tabs and while typing.
  const bar = useTabBarSpace()
  const [footerH, setFooterH] = useState(0)
  // A footer handed up by a `PinnedFooter` inside the content; the `footer` prop wins when both are given.
  const [pinned, setPinned] = useState<ReactNode>(null)
  const footer = footerProp ?? pinned
  const m = useRef({ footerH: 0, scrollY: 0, viewportH: 0 })
  const report = (patch: Partial<typeof m.current>) => {
    m.current = { ...m.current, ...patch }
    onMetrics?.(m.current)
  }
  const sunk = surface === 'sunk'
  return (
    <View style={{ backgroundColor: sunk ? color.paperSunk : color.paper, flex: 1 }}>
      {/* The wash (SIMPLE_CHANGES.md §1.2): under the status bar, behind the content. Under a native header it starts at
          the header's own colour, the wash's first stop (ui/stack-header.ts), so the two join without an edge. */}
      {sunk ? null : <Wash top={top} />}
      <ScrollView
        contentContainerStyle={{
          gap,
          // The footer's height counts only while there is a footer, so removing it gives the normal padding back.
          paddingBottom: 32 + (footer ? footerH : 0) + bar, // space[8]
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
        <FooterSlot.Provider value={setPinned}>
          {header}
          {children}
        </FooterSlot.Provider>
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
          style={{ bottom: bar, left: 0, position: 'absolute', right: 0 }}
        >
          {footer}
        </View>
      ) : null}
      {/* Opaque status-bar strip in paper, so scrolled content never shows behind the system icons (T-DT-05 A-22). */}
      <View
        pointerEvents="none"
        style={[
          { backgroundColor: STATUS_SCRIM, height: top, left: 0, position: 'absolute', right: 0, top: 0 },
          sunk ? { backgroundColor: color.paperSunk } : null,
        ]}
      />
    </View>
  )
}

/**
 * A list row: at least 56 dp, an optional 24 dp ink icon (or any `lead`, such as a coin logo) with no tile, the title in
 * `bodyStrong`, an optional second line in `meta`, an optional end text in `note` `muted`, and at the right a value, a
 * `lineStrong` chevron or a switch. Pressed: `paperSunk`.
 */
export function Row({
  icon,
  lead,
  label,
  detail,
  end,
  onPress,
  right,
  accessibilityLabel,
  accessibilityHint,
}: {
  icon?: IconName
  lead?: ReactNode
  label: string
  detail?: string
  end?: string
  onPress?: () => void
  right?: ReactNode
  accessibilityLabel?: string
  accessibilityHint?: string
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
      {lead ?? (icon ? <Icon name={icon} size={24} tone={color.ink} /> : null)}
      <View style={{ flex: 1 }}>
        <T variant="bodyStrong">{label}</T>
        {detail ? <T variant="meta">{detail}</T> : null}
      </View>
      {end ? (
        <T tone={color.muted} variant="note">
          {end}
        </T>
      ) : null}
      {right ?? (onPress ? <Icon name="chevron-right" size={20} tone={color.lineStrong} /> : null)}
    </View>
  )
  if (!onPress) return body(false)
  return (
    <Pressable
      accessibilityHint={accessibilityHint ?? detail}
      accessibilityLabel={accessibilityLabel ?? [label, end].filter(Boolean).join(', ')}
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
 * CoinGecko attribution at the foot of every screen that shows prices: "Data provided by CoinGecko" as a `brand` text
 * link with `external-link`, 48 dp target.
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
      <T style={{ fontFamily: font.sansSemibold }} tone={color.brand} variant="meta">
        {text}
      </T>
      <Icon name="external-link" size={16} tone={color.brand} />
    </Pressable>
  )
}
