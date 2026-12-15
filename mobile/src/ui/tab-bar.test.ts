import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { color, motion } from '@/theme/tokens'
import { TABS } from '@/ui/icons.generated'
import {
  DIARY_TITLE,
  expandedWidth,
  guessLabelWidth,
  LABEL_LEFT,
  LABEL_MAX_SCALE,
  maxExpanded,
  PILL,
  pillWidth,
  PROFILE_ROUTE,
  TAB_ITEMS,
} from '@/ui/tabs'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

// T-PD-11 made the floating bar; T-PD-23 took Profile off it, renamed Diary and made the active tab an expanding pill.
describe('floating tab bar (T-PD-11, T-PD-23)', () => {
  const layout = read('app/(tabs)/_layout.tsx')
  const bar = read('ui/tab-bar.tsx')

  it('has three tabs, their routes and their order; Profile is not one of them', () => {
    expect(TAB_ITEMS.map((t) => `${t.name}:${t.title}`)).toEqual([
      'discover:Discover',
      'play:Play',
      'diary:Trading diary',
    ])
    expect(TAB_ITEMS.some((t) => t.name === 'profile')).toBe(false)
    expect(layout).toContain('items={TAB_ITEMS}')
    expect(layout).toContain('{TAB_ITEMS.map((t) => (')
    // The bar draws a tab only for a route that has an item, so the Profile route never gets one.
    expect(bar).toContain('if (!item) return null')
  })

  it('the Diary tab is named "Trading diary" on the bar and as its page title, and "Diary" alone is gone', () => {
    expect(DIARY_TITLE).toBe('Trading diary')
    const files = [
      'app/(tabs)/_layout.tsx',
      'features/discipline/diary-screen.tsx',
      'features/discipline/paywall.tsx',
      'features/discipline/store-gate.tsx',
    ]
    for (const f of files) expect(read(f), f).not.toMatch(/title[=:]\s*\{?['"]Diary['"]/)
    // T-PD-25: the diary builds its title row once and floats it over each of its four states.
    const diary = read('features/discipline/diary-screen.tsx')
    expect(diary.match(/title=\{DIARY_TITLE\}/g)).toHaveLength(2)
    expect(diary).toContain('const bar = <AppBar title={DIARY_TITLE} />')
    expect(diary.match(/<Screen floating=\{bar\}/g)).toHaveLength(4)
    expect(read('features/discipline/paywall.tsx')).toContain('<AppBar title={DIARY_TITLE} />')
    // Screen readers get the same name: the tab's label is its title.
    expect(layout).toContain('tabBarAccessibilityLabel: t.title')
  })

  it('has an outline and a filled icon for every tab and for Profile, drawn in currentColor', () => {
    for (const n of ['discover', 'play', 'diary', 'profile'] as const) {
      expect(TABS[n]).toContain('stroke="currentColor"')
      expect(TABS[`${n}-fill`]).toContain('fill="currentColor"')
      expect(TABS[n]).toContain('viewBox="0 0 24 24"')
    }
  })

  it('keeps tab roles, the full name as the label also when it is hidden, selected state, and 48 dp targets', () => {
    expect(bar).toContain('accessibilityRole="tablist"')
    expect(bar).toContain('accessibilityRole="tab"')
    expect(bar).toContain('accessibilityState={{ selected }}')
    expect(bar).toContain('accessibilityLabel={item.title}')
    expect(bar).toMatch(/minWidth: 48/)
    expect(bar).toContain('minHeight: PILL.height')
    expect(PILL.height).toBeGreaterThanOrEqual(48)
    expect(PILL.collapsed).toBeGreaterThanOrEqual(48)
    // The row of labels that is only measured is hidden from screen readers.
    expect(bar).toMatch(/accessibilityElementsHidden\s+importantForAccessibility="no-hide-descendants"/)
  })

  it('an inactive tab is its icon alone; the active one is a filled green pill with icon and label side by side', () => {
    expect(bar).toContain('<TabIcon filled={false} name={item.icon} tone={color.muted} />')
    expect(bar).toContain('<TabIcon filled name={item.icon} tone={color.onBrand} />')
    expect(bar).toMatch(/fill: \{\s*backgroundColor: color\.brand,/)
    expect(bar).toContain('tone={color.onBrand}')
    // Shape, not colour alone: the selected tab is wider, filled and shows its name.
    // T-PD-25: `open` is "active and its name shows"; scrolling down closes it while the pill stays green.
    expect(bar).toContain('width: pillWidth(open.value, wide)')
    expect(bar).toContain('const fill = useAnimatedStyle(() => ({ opacity: on.value }))')
    expect(LABEL_LEFT).toBe(PILL.iconLeft + PILL.icon + PILL.gap)
    // The icon sits in the middle of the collapsed pill and does not move when the pill grows.
    expect(PILL.iconLeft).toBe((PILL.collapsed - PILL.icon) / 2)
  })

  it('animates width and label opacity for about 220 ms, ease out, and not at all with reduced motion', () => {
    expect(motion.tabMs).toBe(220)
    expect(PILL.ms).toBe(220)
    expect(bar).toContain('const ease = { duration: PILL.ms, easing: Easing.out(Easing.cubic) }')
    expect(bar).toContain('on.value = reduced ? to : withTiming(to, ease)')
    expect(bar).toContain('open.value = reduced ? wideTo : withTiming(wideTo, ease)')
    expect(bar).toContain('const label = useAnimatedStyle(() => ({ opacity: open.value }))')
    expect(bar).toContain('useReducedMotion()')
    expect(bar).not.toContain('withSpring')
  })

  it('the pill is as wide as its label needs and never wider than the room the other tabs leave', () => {
    expect(pillWidth(0, 160)).toBe(PILL.collapsed)
    expect(pillWidth(1, 160)).toBe(160)
    expect(pillWidth(0.5, 160)).toBe((PILL.collapsed + 160) / 2)
    expect(expandedWidth(100, 400)).toBe(LABEL_LEFT + 100 + PILL.endPad)
    expect(expandedWidth(99.2, 400)).toBe(LABEL_LEFT + 100 + PILL.endPad)
    expect(expandedWidth(300, 200)).toBe(200)
    expect(expandedWidth(0, 10)).toBe(PILL.collapsed)
    // A 360 dp screen: 16 dp at each side, 6 dp of padding at each end, two collapsed tabs and two 4 dp gaps.
    const room = maxExpanded(360 - 32 - 12, 3, 4)
    expect(room).toBe(316 - 2 * (PILL.collapsed + 4))
    // "Trading diary", the longest name, fits it even at the label's largest size.
    expect(LABEL_MAX_SCALE).toBe(1.2)
    expect(expandedWidth(guessLabelWidth(DIARY_TITLE) * LABEL_MAX_SCALE, room)).toBeLessThan(room)
    expect(bar.match(/maxFontSizeMultiplier=\{LABEL_MAX_SCALE\}/g)).toHaveLength(2)
  })

  it('the white pill floats in the middle, and falls back to a solid bar without blur', () => {
    expect(bar).toMatch(/bar: \{\s*alignSelf: 'center',/)
    expect(bar).toContain('borderRadius: radius.full')
    // The rule for when to blur moved to ui/glass.tsx (T-PD-25); the bar still uses it.
    expect(bar).toContain("import { useGlass } from '@/ui/glass'")
    expect(read('ui/glass.tsx')).toContain('isReduceTransparencyEnabled')
    expect(bar).toContain("backgroundColor: blur ? 'transparent' : color.paper")
  })

  it('white on the green pill and the grey inactive icon both have enough contrast', () => {
    expect(contrast(color.onBrand, color.brand)).toBeGreaterThanOrEqual(4.5)
    // An icon needs 3 : 1 (WCAG 1.4.11); `muted` on the white bar clears the 4.5 of text.
    expect(contrast(color.muted, color.paper)).toBeGreaterThanOrEqual(4.5)
  })

  it('gives every tab screen room below its content, and lifts a pinned footer above the bar', () => {
    const prim = read('ui/primitives.tsx')
    expect(prim).toContain('useTabBarSpace()')
    // T-PD-35: above the bar when the keyboard is closed; directly above the keyboard while it is open.
    expect(prim).toContain('const lift = keyboardH > 0 ? keyboardH : bar')
    expect(prim).toMatch(/paddingBottom: 32 \+ \(footer \? footerH : 0\) \+ lift/)
    expect(prim).toContain('bottom: lift,')
    expect(layout).toContain('<TabBarSpace.Provider value={keyboard ? 0 : insets.bottom + BAR_LIFT + barH}>')
  })

  it('a second press on the active tab still reaches the navigator, so it pops to the tab root', () => {
    expect(bar).toContain("emit({ canPreventDefault: true, target: route.key, type: 'tabPress' })")
    expect(bar).toContain('if (!selected && !event.defaultPrevented) go(route.key)')
    for (const tab of ['discover', 'play', 'diary', 'profile']) {
      expect(read(`app/(tabs)/${tab}/_layout.tsx`), tab).toContain('export const unstable_settings = TAB_STACK_SETTINGS')
    }
  })
})

describe('Profile opens from a button, not from the bar (T-PD-23)', () => {
  const layout = read('app/(tabs)/_layout.tsx')
  const prim = read('ui/primitives.tsx')

  it('Profile is still a route of the tab navigator, so /profile and every link into it keep working', () => {
    expect(PROFILE_ROUTE).toEqual({ name: 'profile', title: 'Profile' })
    expect(layout).toContain('<Tabs.Screen name={PROFILE_ROUTE.name} options={{ title: PROFILE_ROUTE.title }} />')
    expect(fs.existsSync(path.join(__dirname, '..', 'app/(tabs)/profile/index.tsx'))).toBe(true)
    // Links that already pointed into Profile are untouched.
    expect(read('features/discover/discover-screen.tsx')).toContain("router.push('/profile/methodology')")
    expect(read('features/profile/profile-screen.tsx')).toContain("router.push('/profile/futures')")
  })

  it('back from Profile returns to the tab it was opened from', () => {
    expect(layout).toContain('backBehavior="history"')
    expect(prim).toContain("onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))}")
    expect(read('features/profile/profile-screen.tsx')).toContain('<AppBar back profile={false} title="Profile" />')
  })

  it('the button is a green circle of 44 dp in a 48 dp target, named "Profile"', () => {
    // T-PD-25: the profile button is the shared CircleButton in its `brand` tone.
    const button = prim.slice(prim.indexOf('export function ProfileButton'), prim.indexOf('export function BackButton'))
    expect(button).toContain('<CircleButton')
    expect(button).toContain('label="Profile"')
    expect(button).not.toContain('tone="tint"')
    expect(button).toContain("onPress={() => router.push('/profile')}")
    expect(button).toContain('<TabIcon filled name="profile" size={22} tone={color.onBrand} />')
    const circle = prim.slice(prim.indexOf('export function CircleButton'), prim.indexOf('export function ProfileButton'))
    expect(circle).toContain('accessibilityLabel={label}')
    expect(circle).toContain('accessibilityRole="button"')
    expect(circle).toMatch(/height: MIN_TOUCH,[^}]*width: MIN_TOUCH/)
    expect(circle).toContain('height: CIRCLE_BUTTON_DP')
    expect(circle).toContain('width: CIRCLE_BUTTON_DP')
    expect(circle).toContain("tone = 'brand',")
    expect(circle).toContain("{ bg: color.brand, down: color.brandPressed, edge: 'rgba(255,255,255,0.32)', fg: color.onBrand }")
    expect(circle).toContain('borderRadius: radius.full')
    expect(prim).toContain('export const CIRCLE_BUTTON_DP = 44')
  })

  it('it sits on the title row of every tab root, at the right, and nowhere else', () => {
    const appBar = prim.slice(prim.indexOf('export function AppBar'), prim.indexOf('export function SectionHead'))
    expect(appBar).toContain('profile = true,')
    // T-PD-26: the right slot holds the bell, then the profile button (rightmost).
    const right = appBar.slice(appBar.indexOf('right={'), appBar.indexOf('title={title}'))
    expect(right).toContain('profile ? (')
    expect(right.indexOf('<NotificationsButton />')).toBeGreaterThan(-1)
    expect(right.indexOf('<NotificationsButton />')).toBeLessThan(right.indexOf('<ProfileButton />'))
    // Title first, then the right slot, in one row (PageHeader, T-PD-25).
    const header = prim.slice(prim.indexOf('export function PageHeader'), prim.indexOf('export function AppBar'))
    expect(header.indexOf('variant="screenTitle"')).toBeLessThan(header.indexOf('{right ?'))
    expect(header).toMatch(/flexDirection: 'row'/)
    // T-PD-25: each tab root builds the row once and hands it to Screen as `floating`, so it stays over the content.
    const roots = {
      'features/discover/discover-screen.tsx': 1,
      'features/play/play-screen.tsx': 1,
      'features/discipline/diary-screen.tsx': 1,
      'features/discipline/paywall.tsx': 1,
      'features/discipline/store-gate.tsx': 1,
    }
    for (const [file, bars] of Object.entries(roots)) {
      const src = read(file)
      expect(src.match(/<AppBar\b/g), file).toHaveLength(bars)
      expect(src, file).not.toContain('profile={false}')
      expect(src, file).toMatch(/floating=\{/)
      expect(src, file).not.toMatch(/header=\{<AppBar/)
    }
    // No other screen draws an AppBar or the button: nested screens use the native header.
    const others = walk(path.join(__dirname, '..'))
      .filter((f) => f.endsWith('.tsx') && !f.endsWith('ui/primitives.tsx'))
      .filter((f) => /<AppBar\b|<ProfileButton\b/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(path.join(__dirname, '..'), f))
      .sort()
    expect(others).toEqual([...Object.keys(roots), 'features/profile/profile-screen.tsx'].sort())
  })
})

describe('the welcome flow is outside the tabs (T-PD-23 §4)', () => {
  it('has no tab bar and no profile button', () => {
    expect(fs.existsSync(path.join(__dirname, '..', 'app/welcome.tsx'))).toBe(true)
    expect(fs.existsSync(path.join(__dirname, '..', 'app/(tabs)/welcome.tsx'))).toBe(false)
    for (const f of ['app/welcome.tsx', 'features/onboarding/paradox-screen.tsx']) {
      expect(read(f), f).not.toMatch(/AppBar|ProfileButton|GlassTabBar|tab-bar/)
    }
  })

  it('still opens first while the flag is unset, and replays from Profile, About, "The 8 paradoxes"', () => {
    expect(read('app/(tabs)/_layout.tsx')).toContain("if (entry !== '/discover') return <Redirect href={entry} />")
    expect(read('app/index.tsx')).toContain('<Redirect href={entryRoute(local)} />')
    const profile = read('features/profile/profile-screen.tsx')
    expect(profile).toContain("<Row icon=\"circle-play\" label={PARADOX_ROW} onPress={() => router.push('/welcome?replay=1')} />")
    expect(profile.indexOf('title="About the"')).toBeLessThan(profile.indexOf('label={PARADOX_ROW}'))
  })
})

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    return e.isDirectory() ? walk(p) : [p]
  })
}

/** WCAG 2 contrast ratio of two #RRGGBB colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}
