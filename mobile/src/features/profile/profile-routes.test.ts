import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { PROFILE_ROUTES, profileRedirect, profileRoutes, walletRows } from './profile-routes'
import { NOT_IN_BUILD, PROFILE_FEATURES, ROADMAP } from './roadmap'

const ROOT = path.resolve(__dirname, '../../..')
const PROFILE_DIR = path.join(ROOT, 'src/app/(tabs)/profile')
const APP_DIR = path.join(ROOT, 'src/app')

const read = (p: string) => fs.readFileSync(p, 'utf8')
function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full) : [full]
  })
}

describe('release build: no signing or settings tool is offered', () => {
  const release = profileRoutes(false)
  const dev = profileRoutes(true)

  it('the release route table has no route that signs or sends', () => {
    expect(release.filter((r) => r.signs)).toEqual([])
    expect(release.map((r) => r.name)).not.toContain('wallet-actions')
  })

  it('the release route table has no editable settings screen either (Network lets the user change the RPC)', () => {
    expect(release.map((r) => r.name)).not.toContain('cluster')
    expect(release.filter((r) => r.kind === 'wallet-tool' || r.kind === 'settings')).toEqual([])
  })

  it('release keeps the read-only and content screens (Futures is off while its flag is off)', () => {
    expect(release.map((r) => r.name).sort()).toEqual([
      'activity',
      'index',
      'kill-switch',
      'licences',
      'methodology',
      'plan-access',
      'roadmap',
    ])
  })

  it('Futures is not release-visible and not reachable in development either while its flag is off', () => {
    expect(PROFILE_FEATURES.futuresRow).toBe(false)
    const futures = PROFILE_ROUTES.find((r) => r.name === 'futures')!
    expect(futures.releaseVisible).toBe(false)
    expect(profileRoutes(true).map((r) => r.name)).not.toContain('futures')
    expect(profileRoutes(false).map((r) => r.name)).not.toContain('futures')
  })

  it('development still has the tools (the code is kept for development)', () => {
    expect(dev.map((r) => r.name)).toEqual(expect.arrayContaining(['wallet-actions', 'cluster']))
  })

  it('the Profile wallet menu has no signing entry in release, and only the read-only Activity row', () => {
    const rows = walletRows(false)
    expect(rows.map((r) => r.id)).toEqual(['activity'])
    for (const r of rows) {
      expect(r.href).not.toMatch(/wallet-actions|cluster/)
      expect(`${r.label} ${r.detail}`).not.toMatch(/sign a message|test transaction|rpc/i)
    }
  })

  it('the development menu lists the tools', () => {
    expect(walletRows(true).map((r) => r.id)).toEqual(['wallet-actions', 'activity', 'cluster'])
  })
})

describe('direct navigation to Futures (T-A5-14 UX06)', () => {
  it('redirects to the Roadmap while the Futures flag is off', () => {
    expect(profileRedirect('futures')).toBe('/profile/roadmap')
  })

  it('does not redirect when the flag is on, nor for routes without a flag', () => {
    expect(profileRedirect('futures', { ...PROFILE_FEATURES, futuresRow: true })).toBeNull()
    for (const name of ['index', 'methodology', 'licences', 'roadmap', 'activity'] as const)
      expect(profileRedirect(name), name).toBeNull()
  })

  it('the route file uses the redirect before it renders the screen', () => {
    const src = read(path.join(PROFILE_DIR, 'futures.tsx'))
    expect(src).toContain("profileRedirect('futures')")
    expect(src).toMatch(/<Redirect href=\{target\}/)
    expect(src.indexOf('<Redirect')).toBeLessThan(src.indexOf('<FuturesScreen'))
  })

  it('the Roadmap still lists Futures as not in this build', () => {
    expect(ROADMAP.find((i) => i.id === 'futures')?.status).toBe(NOT_IN_BUILD)
  })
})

describe('the files on disk match the policy (a new template tool route fails here until classified)', () => {
  const routeFiles = fs
    .readdirSync(PROFILE_DIR)
    .filter((f) => f.endsWith('.tsx') && f !== '_layout.tsx')
    .map((f) => f.replace(/\.tsx$/, ''))

  it('every profile route file is classified, and every classified route has a file', () => {
    expect(routeFiles.sort()).toEqual(PROFILE_ROUTES.map((r) => r.name).sort())
  })

  it('every route that is not shown in release redirects away (<DevOnly>, or the feature-flag redirect)', () => {
    for (const r of PROFILE_ROUTES.filter((x) => !x.releaseVisible)) {
      const src = read(path.join(PROFILE_DIR, `${r.name}.tsx`))
      if (r.flag) expect(src, r.name).toContain(`profileRedirect('${r.name}')`)
      else expect(src, r.name).toContain('<DevOnly>')
    }
  })

  it('a route behind a flag is only release-visible when its flag is on', () => {
    for (const r of PROFILE_ROUTES.filter((x) => x.flag))
      expect(r.releaseVisible, r.name).toBe(PROFILE_FEATURES[r.flag!])
  })

  it('DevOnly sends non-development builds to Profile', () => {
    const src = read(path.join(ROOT, 'src/features/profile/dev-only.tsx'))
    expect(src).toContain('__DEV__')
    expect(src).toMatch(/<Redirect href="\/profile"/)
  })

  it('the template tools are imported by no route except the gated wallet-actions one', () => {
    const importers = walk(APP_DIR)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /features\/tools\//.test(read(f)))
      .map((f) => path.relative(PROFILE_DIR, f))
    expect(importers).toEqual(['wallet-actions.tsx'])
  })

  it('the Profile screen has no hard-wired link to a tool route', () => {
    const src = read(path.join(ROOT, 'src/features/profile/profile-screen.tsx'))
    expect(src).not.toMatch(/profile\/wallet-actions|Wallet actions|Sign a message/)
    expect(src).toContain('walletRows(')
    // The one remaining Network link (signed-out card) is development only.
    const network = src.split('\n').filter((l) => l.includes('/profile/cluster'))
    expect(network).toEqual([])
  })

  it('the profile Stack registers the tool screens only in development', () => {
    const src = read(path.join(PROFILE_DIR, '_layout.tsx'))
    expect(src).toMatch(/__DEV__/)
  })
})
