import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { MIN_TOUCH, STATUS_SCRIM } from './shared-sizes'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../..', rel), 'utf8')

describe('shared components (A-24, A-22)', () => {
  it('touch targets are at least 48 dp', () => {
    expect(MIN_TOUCH).toBe(48)
  })

  it('the segmented control uses that minimum (it was 40 dp)', () => {
    const src = read('src/ui/primitives.tsx')
    const seg = src.slice(src.indexOf('export function Segmented'), src.indexOf('// ---------- layout'))
    expect(seg).toMatch(/minHeight: MIN_TOUCH/)
    expect(seg).not.toMatch(/minHeight: 40/)
  })

  it('the status-bar scrim is opaque, so scrolled content never shows behind the system icons', () => {
    expect(STATUS_SCRIM).toMatch(/^#[0-9A-Fa-f]{6}$/)
    const src = read('src/ui/primitives.tsx')
    expect(src).toMatch(/backgroundColor: STATUS_SCRIM/)
    expect(src).not.toMatch(/rgba\(255,255,255,0\.94\)/)
  })
})
