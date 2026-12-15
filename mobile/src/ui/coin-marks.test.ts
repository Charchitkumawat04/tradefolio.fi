import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { COINS } from '@/ui/icons.generated'

import { coinMarkXml } from './coin-marks'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../..', rel), 'utf8')

// The assets Discover covers, read from local-store.ts (it imports native storage, so it cannot be imported here).
const ASSETS = [
  ...read('src/features/local/local-store.ts')
    .match(/export const ASSETS: AssetId\[\] = \[([^\]]+)\]/)![1]!
    .matchAll(/'([A-Z]+)'/g),
].map((m) => m[1]!)

// T-DT-05 A-12: Discover and the signal screen drew improvised coin logos in code. The vendored, licensed marks
// (cryptocurrency-icons 0.18.1, CC0-1.0, src/assets/icons/coins) are now the only coin marks.
describe('coin marks come from the vendored set (A-12)', () => {
  it('every asset the app covers has a vendored mark', () => {
    expect(ASSETS).toEqual(['SOL', 'BTC', 'ETH'])
    for (const a of ASSETS) expect(coinMarkXml(a), a).toBe(COINS[a as keyof typeof COINS])
  })

  it('unknown assets get no mark (the caller shows a letter tile)', () => {
    expect(coinMarkXml('DOGE')).toBeNull()
    expect(coinMarkXml('')).toBeNull()
  })

  it('the vendored files are the ones credited, with their CC0 licence beside them', () => {
    const readme = read('src/assets/icons/coins/README.md')
    expect(readme).toMatch(/cryptocurrency-icons@0\.18\.1/)
    expect(read('src/assets/icons/coins/LICENSE.md')).toMatch(/CC0 1\.0 Universal/)
  })

  it('coin.tsx no longer draws coin shapes by hand', () => {
    const src = read('src/ui/coin.tsx')
    expect(src).not.toMatch(/\bCircle\b|\bPath\b|LinearGradient|MARKS/)
    expect(src).toMatch(/coinMarkXml\(/)
  })
})
