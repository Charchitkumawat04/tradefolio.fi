import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { NOT_IN_BUILD } from '@/features/profile/roadmap'

// T-A5-25: one voice in headings (no nested serif accent) and sentence-case eyebrows (no tracked all-caps). The tests
// read the source, because vitest here has no component renderer.

const SRC = path.resolve(__dirname, '..')
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8')

const walk = (dir: string, out: string[] = []): string[] => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name)
    if (f.isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name)) out.push(p)
  }
  return out
}
const files = walk(SRC)
const rel = (f: string) => path.relative(SRC, f)

describe('headings read in one voice (T-A5-25 item 1)', () => {
  it('no heading nests a serif accent any more', () => {
    const hits = files.filter((f) => /variant=["']serif["']|variant: ['"]serif['"]/.test(fs.readFileSync(f, 'utf8')))
    expect(hits.map(rel)).toEqual([])
  })

  it('no serif and no italic: the display face is reached only through the type roles', () => {
    // T-DT-07 (green, SIMPLE_CHANGES.md §1.3): Instrument Sans 600 for titles, claims and figures, Inter for the rest.
    // No serif face is loaded and no screen sets the display font itself.
    expect(read('ui/text.tsx')).not.toMatch(/\bserif: \{/)
    expect(read('theme/tokens.ts')).not.toMatch(/InstrumentSerif|Literata|serif:/)
    expect(read('theme/fonts.ts')).not.toMatch(/instrument-serif|InstrumentSerif|literata/i)
    expect(files.filter((f) => /font\.serif/.test(fs.readFileSync(f, 'utf8'))).map(rel)).toEqual([])
    expect(files.filter((f) => /fontStyle:\s*['"]italic/.test(fs.readFileSync(f, 'utf8'))).map(rel)).toEqual([])
  })

  it('SectionHead is one ink-coloured line; the accent is plain continuation text', () => {
    const src = read('ui/primitives.tsx')
    const head = src.slice(src.indexOf('export function SectionHead'), src.indexOf('export function Row'))
    expect(head).not.toContain('color.inkMuted')
    expect(head).not.toMatch(/<T variant=/) // no nested styled Text inside the title
    expect(head).toContain('{title}')
    expect(head).toMatch(/accent \? ` \$\{accent\}` : null/)
  })

  it('the accent words and their positions are kept at every call site', () => {
    // T-DT-07 (SIMPLE_CHANGES.md §2.2): the second headline "Rule triggered · long on …" is removed; the rule's sentence
    // is the one heading, in `claimLarge`.
    expect(read('features/signals/signal-screen.tsx')).toMatch(/accessibilityRole="header" variant="claimLarge"/)
    expect(read('features/profile/profile-screen.tsx')).toContain('when you want to.')
    // T-DT-07: nested screens take their title from the native stack header (DESIGN.md §7.8), not from the content.
    expect(read('app/(tabs)/profile/_layout.tsx')).toContain("title: 'How we test'")
    const onboarding = read('features/onboarding/onboarding-screen.tsx')
    expect(onboarding).toContain('trading edge.')
    // T-DT-05 A-18: the challenge step no longer asks "Up or down? You decide." above the card's own question; its
    // heading is now CHALLENGE_INTRO.title in welcome.ts.
    expect(onboarding).toContain('{CHALLENGE_INTRO.title}')
    expect(read('features/onboarding/welcome.ts')).toContain("title: 'A real history challenge'")
  })

  it('no accent overrides the parent heading with its own size', () => {
    // the old serif accents carried fontSize 24-48 overrides; the nested Text now has none
    expect(read('features/profile/methodology-screen.tsx')).not.toMatch(/fontSize: 36/)
    expect(read('features/onboarding/onboarding-screen.tsx')).not.toMatch(/fontSize: 48|fontSize: 30 \}\}>/)
    expect(read('features/profile/profile-screen.tsx')).not.toMatch(/fontSize: 28/)
    expect(read('features/signals/signal-screen.tsx')).not.toMatch(/style=\{\{ fontSize: 26 \}\}/)
  })
})

describe('eyebrows are sentence case (T-A5-25 item 2)', () => {
  // T-DT-07: DESIGN.md §3.2 and §13.2 retire the eyebrow role ("No small label above a heading"). What replaced it,
  // `meta` and `label`, must stay sentence case with no tracking or case transform.
  const role = (name: string) => {
    const text = read('ui/text.tsx')
    return text.slice(text.indexOf(`${name}: {`), text.indexOf('\n', text.indexOf(`${name}: {`)))
  }

  it('the eyebrow role is gone; meta and label are untracked, with no case transform', () => {
    expect(read('ui/text.tsx')).not.toMatch(/\beyebrow\b/)
    for (const r of ['meta', 'label']) {
      const e = role(r)
      expect(e, r).toContain('font.sans')
      expect(e, r).not.toMatch(/letterSpacing|textTransform|uppercase/)
    }
  })

  it('the pill Tag no longer re-adds tracking', () => {
    expect(read('ui/primitives.tsx')).not.toMatch(/letterSpacing: 0\.76/)
  })

  it('nothing in the app forces upper case, except the chart WebView, the wallet template heading and wallet names', () => {
    const hits = files
      .filter((f) => /textTransform|uppercase|toUpperCase/.test(fs.readFileSync(f, 'utf8')))
      .map(rel)
      .sort()
    // chart-html.ts is the WebView (out of scope); wallet-feature-activity.tsx is the Solana wallet template's
    // date-group heading, a className, not the eyebrow role. wallet-name.ts (T-DT-05 A-05) capitalises only the first
    // letter of each word of a wallet slug ("phantom-wallet" -> "Phantom"); it never shouts a whole word.
    expect(hits).toEqual([
      'features/charts/tv/chart-html.ts',
      'features/wallet/wallet-feature-activity.tsx',
      'features/wallet/wallet-name.ts',
    ])
  })

  it('every literal pill and eyebrow label is authored in sentence case', () => {
    const labels: string[] = [NOT_IN_BUILD]
    for (const f of files) {
      const s = fs.readFileSync(f, 'utf8')
      for (const m of s.matchAll(/<(?:Tag|Eyebrow)\b[^>]*?\blabel="([^"]+)"/g)) labels.push(m[1]!)
      for (const m of s.matchAll(/variant="meta"[^>]*>\s*([A-Za-z][^<{]*?)\s*</g)) labels.push(m[1]!)
    }
    expect(labels.length).toBeGreaterThan(10)
    for (const l of labels) {
      // no word of three or more capitals ("LIVE", "VIEW ONLY"), and not wholly upper case. Real abbreviations and
      // tickers are allowed: they are how the words are written, not shouting.
      const plain = l.replace(/\b(UTC|USD|USDC|SOL|BTC|ETH|APK|SHA|API|ADR)\b/g, '')
      expect(plain, l).not.toMatch(/\b[A-Z]{3,}\b/)
      expect(l, l).not.toBe(l.toUpperCase())
    }
    expect(NOT_IN_BUILD).toBe('Not in this build')
    expect(labels).toContain('Real history')
  })
})
