import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { LICENCES } from './licences'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

// T-DT-05 A-34: the list named Instrument Serif, which the app no longer loads, and showed raw URLs.
describe('Licences list matches what ships (A-34)', () => {
  const names = LICENCES.map((l) => l.name).join(' | ')

  it('lists every font family the app loads, and no other', () => {
    const fonts = read('src/theme/fonts.ts')
    const loaded = new Set([...fonts.matchAll(/'([A-Za-z]+)-[A-Za-z]+':\s*require/g)].map((m) => m[1]!))
    // T-DT-07 (green): Instrument Sans and Inter (SIMPLE_CHANGES.md §1.3). Geist Mono is still embedded in the chart
    // WebView.
    expect([...loaded].sort()).toEqual(['InstrumentSans', 'Inter'])
    expect(names).toMatch(/Instrument Sans/)
    expect(names).toMatch(/Inter\b/)
    expect(names).toMatch(/Geist Mono/)
    expect(names).not.toMatch(/Instrument Serif|General Sans|Literata|Franklin/)
  })

  it('credits the vendored coin marks with their licence and the assets they cover (criterion 3)', () => {
    const coins = LICENCES.find((l) => l.name === 'cryptocurrency-icons 0.18.1')
    expect(coins?.licence).toBe('CC0 1.0')
    expect(coins?.note).toMatch(/SOL, BTC, ETH and USDC/)
  })

  it('links are named, never raw URLs', () => {
    for (const l of LICENCES) {
      expect(l.url, l.name).toMatch(/^https:\/\//)
      expect(l.linkLabel, l.name).not.toMatch(/https?:|www\.|\.com|\.org|\.dev/)
    }
  })

  it('the screen renders the list from this module, with link text, and no "Notice" label', () => {
    const src = read('src/features/profile/licences-screen.tsx')
    expect(src).toMatch(/LICENCES\.map/)
    expect(src).toMatch(/it\.linkLabel/)
    expect(src).not.toMatch(/url\.replace\(/)
    expect(src).not.toMatch(/>\s*Notice\s*</)
  })
})
