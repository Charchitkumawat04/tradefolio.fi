import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { font } from './tokens'

// The type families can change (T-DT-12). Two files hold them: `fonts.ts` lists the bundled font files and
// `tokens.ts` maps each role to a face. These checks keep the two in step, so a swap can never fall back silently to
// the system font, and keep face names out of every other file.
const SRC = path.join(__dirname, '..')
const fontsSrc = fs.readFileSync(path.join(__dirname, 'fonts.ts'), 'utf8')
const loaded = new Set([...fontsSrc.matchAll(/'([A-Za-z]+-[A-Za-z]+)':\s*require/g)].map((m) => m[1]!))

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return files(p)
    return /\.tsx?$/.test(e.name) && !/\.test\.ts$|generated/.test(e.name) ? [p] : []
  })
}

describe('fonts live in one place', () => {
  it('every font token except the system monospace is a face that fonts.ts loads', () => {
    for (const [role, face] of Object.entries(font)) {
      if (role === 'mono') continue
      expect(loaded.has(face), `${role} → ${face}`).toBe(true)
    }
  })

  it('fonts.ts loads nothing the tokens do not use', () => {
    const used = new Set<string>(Object.values(font))
    for (const face of loaded) expect(used.has(face), face).toBe(true)
  })

  it('no file outside src/theme names a bundled face; screens use the font tokens', () => {
    const offenders = files(SRC)
      .filter((f) => !f.includes(`${path.sep}theme${path.sep}`))
      .filter((f) => [...loaded].some((face) => fs.readFileSync(f, 'utf8').includes(`'${face}'`)))
      .map((f) => path.relative(SRC, f))
    expect(offenders).toEqual([])
  })
})
