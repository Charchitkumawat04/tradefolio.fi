import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { color, gradient, radius, shadow } from '@/theme/tokens'
import { AT_TOP, SCROLL, trackScroll } from '@/ui/scroll-state'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

// T-PD-25 §2 to §4 and A0's glass notes: one design language on every screen. Components need React Native, so their
// rules are checked in the source; the scroll rule and the contrast on the gradient page are computed.
describe('T-PD-25 one design language', () => {
  const prim = read('ui/primitives.tsx')
  const card = read('ui/card.tsx')
  const bar = read('ui/tab-bar.tsx')
  const screen = prim.slice(prim.indexOf('export function Screen('))

  describe('the page: a soft vertical gradient, never flat grey', () => {
    it('three stops from a pale mint to a warm neutral, light enough for every text colour', () => {
      expect(gradient.page.stops.map((s) => s.offset)).toEqual([0, 0.42, 1])
      for (const stop of gradient.page.stops) {
        expect(contrast(color.ink, stop.color), `ink on ${stop.color}`).toBeGreaterThanOrEqual(7)
        expect(contrast(color.muted, stop.color), `muted on ${stop.color}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(color.ink2, stop.color), `ink2 on ${stop.color}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(color.brand, stop.color), `brand on ${stop.color}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(color.down, stop.color), `down on ${stop.color}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(color.warn, stop.color), `warn on ${stop.color}`).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('every Screen stands on it unless it asks for paper; the stacks and tabs use its top colour between screens', () => {
      expect(screen).toContain("surface = 'page',")
      expect(screen).toContain('{page ? <PageWash /> : <Wash top={top} />}')
      expect(read('ui/stack-header.ts')).toContain('export const PAGE_TOP = gradient.page.stops[0].color')
      for (const tab of ['profile', 'diary', 'discover', 'play']) {
        expect(read(`app/(tabs)/${tab}/_layout.tsx`), tab).toContain('contentStyle: { backgroundColor: PAGE_TOP }')
      }
      expect(read('app/(tabs)/_layout.tsx')).toContain('sceneStyle: { backgroundColor: PAGE_TOP }')
      // The wallet screens that came with the starter template stand on the same page.
      expect(read('features/shell/ui/shell-ui-page.tsx')).toContain('<PageWash />')
    })
  })

  describe('cards', () => {
    it('radius 28 (A0: about 28 to 32), white, one soft shadow', () => {
      expect(radius.card).toBe(28)
      expect(card).toContain('export const CARD_SURFACE = SURFACE')
    })

    it('a Section on the page is a card; inside a card it is a hairline group, so nothing is boxed twice', () => {
      const section = prim.slice(prim.indexOf('export function Section('), prim.indexOf('export function Section(') + 900)
      expect(section).toContain('const inCard = useContext(InCard)')
      expect(section).toContain('if (inCard || !divided) {')
      expect(section).toContain('<View style={[CARD_SURFACE, { flexGrow: 0, gap: space[3], padding: CARD_PAD }, style]}>{children}</View>')
      expect(section).toContain('<InCard.Provider value>')
      // Card and CardGroup say so too.
      expect(card.match(/<InCard\.Provider value>/g)!.length).toBeGreaterThanOrEqual(2)
    })

    it('the screens the packet names are built from cards', () => {
      const uses: Record<string, RegExp> = {
        'features/learn/learn-list.tsx': /<CardSection text=\{LEARN_LINE\} title=\{LEARN_TITLE\}>|<CardSection/,
        'features/learn/lesson-screen.tsx': /<Card\b/,
        'features/discipline/diary-screen.tsx': /<CardGroup\b/,
        'features/discipline/journeys-screen.tsx': /<Card\b/,
        'features/discipline/summary-screen.tsx': /<Card\b/,
        'features/discipline/entry-screen.tsx': /<Card\b/,
        'features/discipline/plan-screen.tsx': /<Card gap=\{space\[4\]\}>/,
        'features/discipline/paywall.tsx': /<Card gap=\{space\[4\]\}>/,
        'features/subscription/paywall-offer.tsx': /<Card\b/,
        'features/subscription/pay-screen.tsx': /<Card\b/,
        'features/capital/kill-switch-screen.tsx': /<Card\b/,
        'features/capital/commit-screen.tsx': /<Card\b/,
        'features/profile/profile-screen.tsx': /<Card\b/,
        'features/profile/roadmap-screen.tsx': /<CardSection\b/,
        'features/onboarding/paradox-screen.tsx': /borderRadius: radius\.card/,
      }
      for (const [file, re] of Object.entries(uses)) expect(read(file), file).toMatch(re)
      // Methodology and licences are built from Section, which is now a card.
      for (const file of ['features/profile/methodology-screen.tsx', 'features/profile/licences-screen.tsx']) {
        expect(read(file), file).toMatch(/<Section\b/)
      }
    })

    it('the plan form still scrolls to the field that blocks saving: card offset plus the field offset inside it', () => {
      const plan = read('features/discipline/plan-screen.tsx')
      expect(plan).toContain('const FIELD_CARD')
      expect(plan).toMatch(/tops\[[^\]]+\]/)
    })
  })

  describe('glass', () => {
    it('the top row of a tab root floats: no surface at the top, a glass strip with a hairline once content is under it', () => {
      expect(screen).toContain('floating,')
      expect(screen).toContain('if (floating) setScrolled(y > 4)')
      expect(screen).toMatch(/\{scrolled \? \(\s*<GlassSurface\s+edge=\{false\}/)
      expect(screen).toContain('borderBottomWidth: StyleSheet.hairlineWidth')
      // Content starts under the row and scrolls behind it.
      expect(screen).toContain('paddingTop: floating ? floatH : underHeader ? space[2] : insets.top')
    })

    it('a blur view is never inside what it blurs: the screen is the target, its header and footer stand outside it', () => {
      expect(screen).toContain('<BlurTargetView ref={target}')
      const inside = screen.slice(screen.indexOf('<BlurTargetView ref={target}'), screen.indexOf('</BlurTargetView>'))
      expect(inside).toContain('<GlassTarget.Provider value={null}>')
      expect(inside).not.toContain('<GlassSurface')
      const after = screen.slice(screen.indexOf('</BlurTargetView>'))
      expect(after).toContain('<GlassTarget.Provider value={target}>')
      expect(read('ui/glass.tsx')).toContain('const target = blurTarget ?? fromScreen ?? undefined')
    })

    it('a pinned footer stands on glass with a hairline at its top; its text is ink', () => {
      expect(prim).toMatch(/<FooterGlass>\{children\}<\/FooterGlass>/)
      const footer = prim.slice(prim.indexOf('export function FooterGlass'), prim.indexOf('export function Screen('))
      expect(footer).toContain('borderTopWidth: StyleSheet.hairlineWidth')
      expect(footer).toContain('<GlassSurface')
      for (const file of ['features/discipline/plan-screen.tsx', 'features/learn/lesson-screen.tsx']) {
        expect(read(file), file).toContain('<FooterGlass')
      }
      // `muted` is not used on glass (kit.test.ts computes why), so the lines under these footers' buttons are ink.
      expect(read('features/capital/kill-switch-screen.tsx')).toMatch(/tone=\{color\.ink\} variant="meta">\{`Next: choose the capital/)
      expect(read('features/capital/commit-screen.tsx')).toMatch(/tone=\{color\.ink\} variant="meta">\s*\{view\.underButton \?\? 'This cannot be undone\.'\}/)
    })

    it('circle buttons have a hairline lighter edge; the back button is glass', () => {
      const circle = prim.slice(prim.indexOf('export function CircleButton'), prim.indexOf('export function ProfileButton'))
      expect(circle).toContain("tone?: 'brand' | 'tint' | 'glass'")
      expect(circle).toContain('borderColor: p.edge')
      const back = prim.slice(prim.indexOf('export function BackButton'), prim.indexOf('export function PageHeader'))
      expect(back).toContain('tone="glass"')
    })
  })

  describe('the nav pill: the active tab is a raised inner pill whose name collapses on scroll down', () => {
    it('scrolling down past the top collapses; scrolling up or reaching the top restores; small moves change nothing', () => {
      let t = AT_TOP
      t = trackScroll(t, 4)
      expect(t.down).toBe(false)
      t = trackScroll(t, 40)
      expect(t.down).toBe(true)
      // A jitter shorter than the step keeps the direction and the anchor.
      const same = trackScroll(t, 40 + SCROLL.step - 1)
      expect(same).toBe(t)
      // A slow drag still adds up, because the anchor did not move.
      expect(trackScroll(same, 40 - SCROLL.step).down).toBe(false)
      t = trackScroll(t, 300)
      expect(t.down).toBe(true)
      t = trackScroll(t, 300 - SCROLL.step)
      expect(t.down).toBe(false)
      t = trackScroll(t, 600)
      expect(t.down).toBe(true)
      // At the top the name is always back, however it got there (a bounce can report a negative offset).
      expect(trackScroll(t, SCROLL.top).down).toBe(false)
      expect(trackScroll(t, -20).down).toBe(false)
      expect(trackScroll(AT_TOP, 0)).toBe(AT_TOP)
    })

    it('Screen reports its scroll and resets on focus; the bar resets on a tab change and passes `compact` to each tab', () => {
      expect(screen).toContain('reportScroll(y)')
      expect(screen).toMatch(/useFocusEffect\(\s*useCallback\(\(\) => \{\s*resetScroll\(\)/)
      expect(bar).toContain('const compact = useScrolledDown()')
      expect(bar).toMatch(/useEffect\(\(\) => \{\s*resetScroll\(\)\s*\}, \[state\.index\]\)/)
      expect(bar).toContain('const wideTo = selected && !compact ? 1 : 0')
      // The collapsed tab keeps its accessible name: only the drawn label fades.
      expect(bar).toContain('accessibilityLabel={item.title}')
      expect(bar).toContain('accessibilityState={{ selected }}')
    })

    it('the active pill is raised: a short shadow under it and a lit top edge', () => {
      expect(shadow.raised).toContain('inset 0px 1px 0px rgba(255,255,255,')
      expect(bar).toContain('boxShadow: shadow.raised')
    })
  })

  describe('T-PD-29: one segmented pill, and an empty ring that can be seen', () => {
    it('every segmented control is the one in ui/primitives; its active pill is rounded, inset and drawn afresh', () => {
      const seg = prim.slice(prim.indexOf('export function Segmented'), prim.indexOf('// ---------- status'))
      // The track clips, so nothing shows outside its rounded ends.
      expect(seg).toMatch(/borderRadius: radius\.full,\s+flexDirection: 'row',\s+minHeight: MIN_TOUCH,[^}]*overflow: 'hidden',/)
      // Inset: the cell pads the pill by 4 dp on every side.
      expect(seg).toContain('padding: space[1] }}')
      // The pill: its own native view, mounted afresh when it becomes active, always fully rounded.
      expect(seg).toContain('collapsable={false}')
      expect(seg).toContain("key={active ? 'on' : 'off'}")
      expect(seg).toMatch(/backgroundColor: active \? color\.paper : pressed \? color\.line : 'transparent',\s+borderRadius: radius\.full,/)
      // No screen draws its own: the three the founder saw and every other use import this one.
      for (const file of [
        'features/play/play-screen.tsx',
        'features/paper/new-trade-screen.tsx',
        'features/paper/ticket-form.tsx',
        'features/learn/lesson-screen.tsx',
        'features/discover/market-screen.tsx',
        'features/signals/signal-screen.tsx',
        'features/profile/futures-screen.tsx',
        'features/discipline/plan-screen.tsx',
      ]) {
        expect(read(file), file).toMatch(/import \{[^}]*\bSegmented\b[^}]*\} from '@\/ui\/primitives'/)
      }
    })

    it('the empty profit and loss ring keeps 3 : 1 against the page and against a white card', () => {
      const ring = read('features/paper/pnl-ring.tsx')
      expect(ring).toContain('export const RING_TRACK = color.lineStrong')
      expect(ring).toContain('stroke={RING_TRACK}')
      expect(ring).not.toContain('stroke={color.paperSunk}')
      for (const stop of gradient.page.stops) {
        expect(contrast(color.lineStrong, stop.color), stop.color).toBeGreaterThanOrEqual(3)
      }
      expect(contrast(color.lineStrong, color.paper)).toBeGreaterThanOrEqual(3)
      // What it was: about 1 : 1 on the page.
      expect(contrast(color.paperSunk, gradient.page.stops[0].color)).toBeLessThan(1.1)
      // The empty track is still not mistaken for a result: both segments stand apart from it.
      expect(color.lineStrong).not.toBe(color.up)
      expect(color.lineStrong).not.toBe(color.down)
    })
  })

  describe('hero and quick actions', () => {
    it('Hero: a small label above one large centred figure, read as one thing', () => {
      const hero = card.slice(card.indexOf('export function Hero'), card.indexOf('export function Hero') + 1200)
      expect(card).toContain('export const HERO_SIZE = 44')
      expect(hero.indexOf('{label}')).toBeLessThan(hero.indexOf('{value}'))
      expect(hero).toContain("alignItems: 'center'")
      expect(hero).toContain('adjustsFontSizeToFit')
      expect(hero).toContain("accessibilityLabel={accessibilityLabel ?? [label, value, sub].filter(Boolean).join(', ')}")
    })

    it('QuickActions: round buttons of 56 dp, a short label under each, each a named button', () => {
      const quick = prim.slice(prim.indexOf('export function QuickActions'), prim.indexOf('export function SectionHead'))
      expect(prim).toContain('export const QUICK_ACTION_DP = 56')
      expect(quick).toContain('accessibilityLabel={a.label}')
      expect(quick).toContain('accessibilityRole="button"')
      expect(quick).toContain('borderRadius: radius.full')
      // The icon's circle first, the drawn label under it.
      expect(quick.indexOf('<Icon name={a.icon}')).toBeLessThan(quick.lastIndexOf('{a.label}'))
      expect(quick.indexOf('<Icon name={a.icon}')).toBeGreaterThan(0)
    })

    it('Trading diary opens with the plan state as its hero, then three actions; nothing about the plan is invented', () => {
      const diary = read('features/discipline/diary-screen.tsx')
      expect(diary).toContain('<Hero label="My plan" value="Not written" />')
      expect(diary).toContain('value={`Version ${s.plan.version}`}')
      expect(diary).toContain('sub={`Journey ${s.journey}`}')
      expect(diary).toContain('<QuickActions actions={ACTIONS} />')
      const actions = diary.slice(diary.indexOf('const ACTIONS'), diary.indexOf('const ACTIONS') + 700)
      for (const label of ['My plan', 'Signals', 'Paper trade']) expect(actions).toContain(`label: '${label}'`)
    })
  })

  describe('onboarding (§4)', () => {
    const welcome = read('features/onboarding/paradox-screen.tsx')

    it('the same page, choices as cards, and the buttons on a glass footer the content scrolls under', () => {
      expect(welcome).toContain('<PageWash />')
      expect(welcome).toContain('<BlurTargetView ref={target}')
      expect(welcome).toMatch(/<GlassSurface\s+blurTarget=\{target\}/)
      expect(welcome).toContain('paddingBottom: space[4] + footerH')
      expect(welcome).toContain('boxShadow: shadow.card')
      // Folio is untouched.
      expect(welcome).toContain('<Folio mood={stepMood(step.id, false)} size={size} />')
    })

    it('the last screen: "Start with Learn" is the primary button, "Look around" the secondary, only there', () => {
      expect(welcome).toContain("if (i === TOTAL_STEPS - 1) return finish('learn')")
      expect(welcome).toContain("{last ? <Button label={LOOK_AROUND} onPress={() => finish('look')} variant=\"secondary\" /> : null}")
      expect(welcome).toContain("onPress={() => finish('skip')}")
    })

    it('Play opens on its Learn view when asked to', () => {
      expect(read('features/play/play-screen.tsx')).toContain("if (params.view === 'learn') setSub('learn')")
    })
  })
})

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
