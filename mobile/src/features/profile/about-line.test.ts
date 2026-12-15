import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { aboutLine } from './about-line'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

// T-DT-05 A-02: the Profile footer showed "v0.0.0" (package.json) and printed the backend host to every user.
describe('Profile about line (A-02)', () => {
  it('shows the app name and the version it is given, and says paper trading is the default', () => {
    expect(aboutLine('tradefolio.fi', '0.1.4')).toBe('tradefolio.fi v0.1.4 · paper trading by default')
  })

  it('never prints a server host', () => {
    const line = aboutLine('tradefolio.fi', '0.1.4')
    expect(line).not.toMatch(/server|workers\.dev|https?:|\.dev\b/)
  })

  it('says the version is unknown rather than inventing one', () => {
    expect(aboutLine('tradefolio.fi', undefined)).toBe('tradefolio.fi · version unknown · paper trading by default')
    expect(aboutLine(undefined, '')).toBe('tradefolio.fi · version unknown · paper trading by default')
  })

  it('the app version is 0.2.0 in app.json (what the build embeds) and in package.json', () => {
    const app = JSON.parse(read('app.json')) as { expo: { version?: string } }
    const pkg = JSON.parse(read('package.json')) as { version: string }
    expect(app.expo.version).toBe('0.2.0')
    expect(pkg.version).toBe('0.2.0')
  })

  it('the Profile screen reads the embedded app version, not package.json, and not the API host', () => {
    const src = read('src/features/profile/profile-screen.tsx')
    expect(src).toMatch(/aboutLine\(/)
    expect(src).toMatch(/expoConfig\?\.version/)
    expect(src).not.toMatch(/package\.json/)
    expect(src).not.toMatch(/API_URL/)
  })
})
