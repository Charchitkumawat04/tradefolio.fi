import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { CARD_NOTICE } from '@/features/signals/signal-types'
import { color, radius, shadow } from '@/theme/tokens'
import { gridColumns, gridRows, gridSlices, TWO_COLUMN_MAX_FONT_SCALE } from '@/ui/card-grid'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', '..', p), 'utf8')

// T-PD-23 §3: Discover restyled as cards. Same facts, numbers, notices and actions; a new surface.
describe('Discover as cards (T-PD-23)', () => {
  const discover = read('features/discover/discover-screen.tsx')
  const card = read('ui/card.tsx')
  const market = read('features/discover/market-card.tsx')
  const signal = read('features/signals/signal-card.tsx')
  const feed = read('features/signals/signal-feed.tsx')
  const setups = read('features/discover/setup-feed.tsx')

  it('a light page with a large title at the left; the freshness line moved under it', () => {
    expect(discover).toContain('surface="sunk"')
    // T-PD-25: the title row floats over the content (glass once it scrolls); the freshness line is muted text, which
    // is not used on glass, so it is the first line of the page under the row.
    expect(discover).toContain('floating={<AppBar title="Discover" />}')
    expect(discover).toContain('header={markets.data ? <FreshnessLine markets={markets.data} /> : null}')
    const prim = read('ui/primitives.tsx')
    // T-PD-25: the page is a soft vertical gradient on every screen; `sunk` is the same page.
    expect(prim).toContain("const page = surface !== 'paper'")
    expect(prim).toContain('backgroundColor: page ? pageTop : color.paper')
    // No mint wash on the page, and the status-bar strip matches the page's top.
    expect(prim).toContain('{page ? <PageWash /> : <Wash top={top} />}')
    expect(prim).toContain('page ? { backgroundColor: pageTop } : null')
  })

  it('a card is white, radius 28 dp, one soft shadow, no border', () => {
    expect(radius.card).toBe(28)
    const surface = card.slice(card.indexOf('const SURFACE'), card.indexOf('export function Card'))
    expect(surface).toContain('backgroundColor: color.paper')
    expect(surface).toContain('borderRadius: radius.card')
    expect(surface).toContain('boxShadow: shadow.card')
    expect(card).not.toMatch(/borderWidth|borderColor/)
    // Soft: every layer of the shadow is under 10% of ink.
    for (const m of shadow.card.matchAll(/rgba\(11,42,34,([\d.]+)\)/g)) expect(Number(m[1])).toBeLessThan(0.1)
  })

  it('each section opens with a short heading and one line, then its cards', () => {
    expect(discover).toContain('<SectionIntro text={SIGNALS_LINE} title="Signals" />')
    expect(discover).toContain('<SectionIntro text={MARKETS_LINE} title="Markets" />')
    expect(discover.indexOf('title="Signals"')).toBeLessThan(discover.indexOf('<SignalFeed'))
    expect(discover.indexOf('<SignalFeed')).toBeLessThan(discover.indexOf('title="Markets"'))
    // The Markets line is the sentence Discover already had; it is shown once.
    expect(discover.match(/Prices are a CoinGecko index, not a price you can trade at\./g)).toHaveLength(1)
    const intro = card.slice(card.indexOf('export function SectionHeader'), card.indexOf('export const SectionIntro'))
    expect(intro).toContain('accessibilityRole="header"')
    expect(card).toContain('export const SectionIntro = SectionHeader')
  })

  it('a figure card reads top to bottom: small label, large bold value lower, one small line under it', () => {
    const figure = card.slice(card.indexOf('export function Figure'), card.indexOf('export function CardGrid'))
    expect(figure).toContain("justifyContent: 'space-between'")
    expect(figure.indexOf('{typeof label')).toBeLessThan(figure.indexOf('{typeof value'))
    expect(figure.indexOf('{typeof value')).toBeLessThan(figure.indexOf('typeof sub'))
    expect(figure).toContain('variant="figureSmall"')
    // A long price shrinks to fit its card; it is never cut.
    expect(figure).toContain('adjustsFontSizeToFit')
  })

  it('coins are cards: price as the large value, the 24-hour change as the small line, the chart one tap away', () => {
    expect(market).toContain('export function MarketCard(')
    expect(market).toContain("value={price ? usd(price) : <Skeleton height={24} style={{ width: 96 }} />}")
    expect(market).toMatch(/sub=\{quote\.data \? <ChangeBadge bp=\{bp\} \/> : stale \? <T tone=\{color\.warn\} variant="meta">Stale<\/T> : null\}/)
    expect(market).toContain("pathname: '/discover/market/[id]'")
    expect(market).toContain('accessibilityHint="Opens the hourly chart"')
    // Ticker and name are both still shown.
    expect(market).toContain('{market.base}')
    expect(market).toContain('{assetName(market.base)}')
    expect(discover).toContain('<MarketCard key={m.id} market={m} />')
    // SOL, BTC, ETH order is unchanged.
    expect(discover).toContain("['SOL', 'BTC', 'ETH'].indexOf(a.base) - ['SOL', 'BTC', 'ETH'].indexOf(b.base)")
  })

  it('short figures go two to a row and an odd last card takes the full width', () => {
    expect(gridRows(3)).toEqual([2, 1])
    expect(gridRows(2)).toEqual([2])
    expect(gridRows(1)).toEqual([1])
    expect(gridRows(0)).toEqual([])
    expect(gridRows(4)).toEqual([2, 2])
    expect(gridSlices(3)).toEqual([
      [0, 2],
      [2, 3],
    ])
    // With a large system font the grid is one column, so a price is never squeezed.
    expect(gridColumns(1)).toBe(2)
    expect(gridColumns(TWO_COLUMN_MAX_FONT_SCALE)).toBe(2)
    expect(gridColumns(1.5)).toBe(1)
    expect(gridRows(3, 1)).toEqual([1, 1, 1])
    expect(card).toContain('gridSlices(items.length, gridColumns(fontScale))')
  })

  it('signals are full-width cards and keep the per-signal notice exactly', () => {
    expect(CARD_NOTICE).toBe('Historical research, not financial advice.')
    expect(signal).toMatch(/<Card\s+accessibilityHint="Opens the evidence for this signal"/)
    expect(signal).toContain('{CARD_NOTICE}')
    expect(signal).not.toContain('PressableRow')
    // Label (coin, ticker, time), then the claim, then the grade, then the notice.
    const row = signal.slice(signal.indexOf('export function SignalRow'), signal.indexOf('// Swap entry'))
    const order = ['<SignalMeta', 'variant="claim"', '<GradeBadge', '{CARD_NOTICE}'].map((s) => row.indexOf(s))
    expect(order.every((n) => n > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // Full width: signals are a column, not a grid.
    expect(feed).not.toContain('CardGrid')
  })

  it('every fact, notice and action of the earlier Discover is still there', () => {
    for (const s of [
      '<Chip label="All"',
      'accessibilityLabel={`${a} only`}',
      '<T variant="notice">{SIGNAL_NOTICE}</T>',
      'How we test',
      "router.push('/profile/methodology')",
      '<Attribution />',
      'title="Market data unavailable"',
      'title="No market matches this filter"',
      'label="Retry"',
      'RefreshControl',
    ]) {
      expect(discover, s).toContain(s)
    }
    for (const s of [
      'title="Tested-rule summary unavailable"',
      'title="Signals unavailable"',
      'label="Show earlier signals"',
      'title="No setups right now"',
      'label="Practise on history"',
      'Triggers appear 5–10 min after the hourly close and are scored later from real candles.',
    ]) {
      expect(feed, s).toContain(s)
    }
  })

  it('loading, empty, stale and error states are cards too', () => {
    // Loading: skeleton cards in the same shapes.
    expect(discover.match(/<MarketCardSkeleton \/>/g)).toHaveLength(3)
    expect(feed).toMatch(/function RowSkeleton\(\) \{\s*return \(\s*<Card>/)
    // Errors and warnings: banners with the cards' radius.
    expect(discover).toMatch(/card\s+icon="wifi-off"\s+title="Market data unavailable"/)
    expect(feed.match(/^\s+card$/gm)).toHaveLength(2)
    expect(read('ui/primitives.tsx')).toContain('borderRadius: card || onPage ? radius.card : radius.md')
    // Empty: the no-match notice and the empty feed.
    expect(discover).toMatch(/<Card>\s*<Notice\s+body="Change the filter or your asset preferences in Profile\."/)
    expect(feed).toMatch(/function StateCard\([^)]*\) \{\s*return \(\s*<Card>/)
    // Stale: the state card (warn title) and the per-coin "Stale" line.
    expect(setups).toMatch(/const c = STATE_CARD\[state\]\s*return \(\s*<Card gap=\{space\[3\]\}>/)
    expect(setups).not.toContain('<Section')
    expect(market).toContain('Stale')
  })

  it('text on the neutral page and on a white card has a contrast of at least 4.5 : 1', () => {
    for (const fg of [color.ink, color.muted, color.brand, color.warn] as const) {
      expect(contrast(fg, color.paperSunk), `${fg} on the page`).toBeGreaterThanOrEqual(4.5)
    }
    for (const fg of [color.ink, color.muted, color.brand, color.warn, color.up, color.down] as const) {
      expect(contrast(fg, color.paper), `${fg} on a card`).toBeGreaterThanOrEqual(4.5)
    }
    // A selected chip is `paper` on `ink`; an unselected one on this page is `ink` on `paper`.
    expect(contrast(color.paper, color.ink)).toBeGreaterThanOrEqual(4.5)
    expect(discover.match(/onSunk/g)).toHaveLength(2)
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
