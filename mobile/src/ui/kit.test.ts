import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { color, glass, motion, radius, shadow } from '@/theme/tokens'

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8')

// T-PD-25 §1: the shared primitives of the one design language. The components need React Native, so their rules are
// checked in the source; the arithmetic (glass contrast, the scale) is computed from the tokens.
describe('T-PD-25 primitives', () => {
  const card = read('card.tsx')
  const prim = read('primitives.tsx')
  const glassSrc = read('glass.tsx')
  const motionSrc = read('motion.ts')
  const kit = read('kit.ts')

  it('one import gives every primitive the packet names', () => {
    for (const name of ['Card', 'StatCard', 'SectionHeader', 'PageHeader', 'CircleButton', 'GlassSurface']) {
      expect(kit, name).toMatch(new RegExp(`\\b${name},`))
    }
    for (const name of ['CardGrid', 'CardGroup', 'usePressScale', 'useStackTransition', 'useTabTransition', 'Screen']) {
      expect(kit, name).toMatch(new RegExp(`\\b${name},`))
    }
  })

  it('Card: white, radius 28 (the packet said 24; A0\'s addition asked for about 28 to 32), soft shadow, no border', () => {
    expect(radius.card).toBe(28)
    const surface = card.slice(card.indexOf('const SURFACE'), card.indexOf('export function Card'))
    expect(surface).toContain('backgroundColor: color.paper')
    expect(surface).toContain('borderRadius: radius.card')
    expect(surface).toContain('boxShadow: shadow.card')
    expect(surface).not.toMatch(/borderWidth|borderColor/)
    for (const m of shadow.card.matchAll(/rgba\(11,42,34,([\d.]+)\)/g)) expect(Number(m[1])).toBeLessThan(0.1)
  })

  it('StatCard: small label, large value, small muted line, in a Card', () => {
    const stat = card.slice(card.indexOf('export function StatCard'), card.indexOf('export function Figure'))
    expect(stat).toContain('<Figure label={label} sub={sub} value={value} />')
    expect(stat).toMatch(/<Card accessibilityHint=\{accessibilityHint\} accessibilityLabel=\{accessibilityLabel\} onPress=\{onPress\}>/)
    const figure = card.slice(card.indexOf('export function Figure'), card.indexOf('export function CardGrid'))
    expect(figure.indexOf('{typeof label')).toBeLessThan(figure.indexOf('{typeof value'))
    expect(figure).toContain('variant="figureSmall"')
    expect(figure).toContain('<T variant="meta">{sub}</T>')
  })

  it('SectionHeader: a heading and one line of description', () => {
    const head = card.slice(card.indexOf('export function SectionHeader'), card.indexOf('export const SectionIntro'))
    expect(head).toContain('accessibilityRole="header"')
    expect(head).toContain('{text ? <T variant="meta">{text}</T> : null}')
  })

  it('PageHeader: the large title at the left and a right slot for circle buttons', () => {
    const header = prim.slice(prim.indexOf('export function PageHeader'), prim.indexOf('export function AppBar'))
    expect(header).toContain('variant="screenTitle"')
    expect(header).toContain('accessibilityRole="header"')
    expect(header.indexOf('{left}')).toBeLessThan(header.indexOf('variant="screenTitle"'))
    expect(header.indexOf('variant="screenTitle"')).toBeLessThan(header.indexOf('{right ?'))
  })

  it('CircleButton: a green circle of 44 dp in a 48 dp target, always named', () => {
    const circle = prim.slice(prim.indexOf('export function CircleButton'), prim.indexOf('export function ProfileButton'))
    expect(prim).toContain('export const CIRCLE_BUTTON_DP = 44')
    expect(circle).toMatch(/label: string\n/)
    expect(circle).toContain('accessibilityLabel={label}')
    expect(circle).toMatch(/height: MIN_TOUCH,[^}]*width: MIN_TOUCH/)
    // Both tones keep the icon readable on its circle.
    expect(contrast(color.onBrand, color.brand)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(color.brand, color.brandTint)).toBeGreaterThanOrEqual(4.5)
  })

  it('GlassSurface: blur where it is real, a translucent fill otherwise, solid with reduce transparency', async () => {
    // glassMode is pure but lives beside React Native imports, so its three lines are checked in the source.
    expect(glassSrc).toContain("if (o.reduceTransparency) return 'solid'")
    expect(glassSrc).toContain("return o.canBlur && o.hasTarget ? 'blur' : 'veil'")
    expect(glassSrc).toContain("backgroundColor: mode === 'solid' ? color.paper : mode === 'veil' ? glass.fill : 'transparent'")
    expect(glassSrc).toContain('isReduceTransparencyEnabled')
    expect(glassSrc).toContain("from 'expo-blur'")
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'))
    expect(pkg.dependencies['expo-blur']).toBeTruthy()
    // The hairline and the lit rim.
    expect(glassSrc).toContain('borderColor: glass.edge')
    expect(glassSrc).toContain('borderColor: glass.rim')
  })

  it('text on glass keeps 4.5 : 1 in the worst case: ink text over ink content', () => {
    expect(glassSrc).toContain('export const GLASS_TEXT = color.ink')
    const alpha = (rgba: string) => Number(/,([\d.]+)\)$/.exec(rgba)![1])
    for (const a of [alpha(glass.veil), alpha(glass.fill)]) {
      // White at this opacity over the darkest thing in the app, and over white.
      expect(contrast(color.ink, over('#FFFFFF', a, color.ink))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color.ink, over('#FFFFFF', a, color.paper))).toBeGreaterThanOrEqual(4.5)
    }
    // Why `muted` is not used on glass: over dark content it is under 4.5.
    expect(contrast(color.muted, over('#FFFFFF', alpha(glass.veil), color.ink))).toBeLessThan(4.5)
  })

  it('press scale 0.98 on cards and buttons, and 220 ms ease-out screen changes; reduce motion turns both off', () => {
    expect(motion.pressScale).toBe(0.98)
    expect(motion.screenMs).toBe(220)
    expect(motionSrc).toContain('return pressed && !reduced ? PRESS_SCALE : 1')
    expect(motionSrc).toContain('const reduced = useReducedMotion()')
    expect(motionSrc).toMatch(/reduced\s+\? \(\{ animation: 'none' \} as const\)\s+: \(\{ animation: 'slide_from_right', animationDuration: SCREEN_MS \}/)
    expect(motionSrc).toContain("config: { duration: SCREEN_MS, easing: Easing.out(Easing.cubic) }")
    expect(motionSrc.match(/animation: 'none'/g)).toHaveLength(2)
    // Cards, buttons and circle buttons all use the one hook.
    expect(card).toContain('style={({ pressed }) => [SURFACE, style, press(pressed)]}')
    expect(prim).toContain("variant === 'text' ? null : press(pressed),")
    const circle = prim.slice(prim.indexOf('export function CircleButton'), prim.indexOf('export function ProfileButton'))
    expect(circle).toContain('press(pressed),')
  })
})

/** `top` at opacity `a` over `bottom`, as #RRGGBB. */
function over(top: string, a: number, bottom: string): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5]
    .map((i) => Math.round(ch(top, i) * a + ch(bottom, i) * (1 - a)).toString(16).padStart(2, '0'))
    .join('')}`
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
