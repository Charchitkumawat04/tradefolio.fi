import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  IN_APP_NOW,
  PROFILE_FEATURES,
  ROADMAP,
  ROADMAP_NOTE,
  ROADMAP_ROW_DETAIL,
  ROADMAP_SECTIONS,
  roadmapItems,
} from './roadmap'

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8')

describe('features that do not work in this build (T-A5-12 item 24)', () => {
  it('are switched off in Profile, not deleted', () => {
    expect(PROFILE_FEATURES).toEqual({ connectApps: false, futuresRow: false, notifications: false })
  })

  it('are listed once, each marked Not in this build', () => {
    expect(ROADMAP.map((r) => r.title)).toEqual([
      'Signal alerts',
      'Futures view',
      'Connect your trading apps',
      'In-app swap',
    ])
    for (const r of ROADMAP) expect(r.status).toBe('Not in this build')
  })

  it('says the swap is in security review, and names no third-party app', () => {
    const swap = ROADMAP.find((r) => r.id === 'swap')!
    expect(swap.detail).toMatch(/security review/i)
    const all = [...ROADMAP, ...IN_APP_NOW].map((r) => `${r.title} ${r.detail}`).join(' ')
    expect(all).not.toMatch(/phantom|solflare|binance|coinbase|kraken|jupiter|okx|bybit/i)
  })
})

describe('Roadmap screen: three sections as cards (T-PD-25 §3)', () => {
  const screen = read('roadmap-screen.tsx')

  it('has the three sections, in order, each with one line under its heading', () => {
    expect(Object.values(ROADMAP_SECTIONS).map((s) => s.title)).toEqual(['In the app now', 'Next', 'Later'])
    for (const s of Object.values(ROADMAP_SECTIONS)) expect(s.text.length).toBeGreaterThan(10)
    const order = ['ROADMAP_SECTIONS.now.title', '<Planned when="next" />', '<Planned when="later" />']
    const at = order.map((s) => screen.indexOf(s))
    expect(at.every((i) => i > 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    // Each section is one card.
    expect(screen.match(/<CardGroup>/g)).toHaveLength(2) // one for "now", one inside Planned (used twice)
    expect(screen).toContain('<CardSection text={ROADMAP_SECTIONS[when].text} title={ROADMAP_SECTIONS[when].title}>')
  })

  it('"In the app now" lists exactly the six things the packet names', () => {
    expect(IN_APP_NOW.map((n) => n.title)).toEqual([
      'Signals on hourly candles',
      'Paper trading',
      'Plan and pre-trade check',
      'Trading diary',
      'Learn',
      'Kill switch',
    ])
  })

  it('"Next" and "Later" hold only what the earlier roadmap listed; nothing is added', () => {
    const next = roadmapItems('next').map((r) => r.title)
    const later = roadmapItems('later').map((r) => r.title)
    expect([...next, ...later].sort()).toEqual(ROADMAP.map((r) => r.title).sort())
    expect(next).toEqual(['Signal alerts', 'Futures view', 'In-app swap'])
    expect(later).toEqual(['Connect your trading apps'])
    // "15-minute candles" and "Trade import" were not on the earlier roadmap, so they are not on this one.
    const all = ROADMAP.map((r) => r.title).join(' | ')
    expect(all).not.toMatch(/15-minute/i)
    expect(all).not.toMatch(/Trade import/i)
    // The wording of each earlier item is unchanged.
    expect(ROADMAP.find((r) => r.id === 'alerts')!.detail).toBe(
      'An opt-in notice when a rule triggers. Nothing is scheduled or sent yet.',
    )
    expect(ROADMAP.find((r) => r.id === 'futures')!.detail).toBe(
      'Open perpetual positions in your wallet, read-only. The screen exists but is not connected to real data.',
    )
    expect(ROADMAP.find((r) => r.id === 'apps')!.detail).toBe(
      'A read-only import of your positions from other apps, to compare them with signals.',
    )
  })

  it('has no date and no promise anywhere', () => {
    const words = [
      ...IN_APP_NOW.flatMap((n) => [n.title, n.detail]),
      ...ROADMAP.flatMap((r) => [r.title, r.detail]),
      ...Object.values(ROADMAP_SECTIONS).flatMap((s) => [s.title, s.text]),
      ROADMAP_NOTE,
      ROADMAP_ROW_DETAIL,
    ].join(' ')
    expect(words).not.toMatch(/\b20\d\d\b|\bQ[1-4]\b|January|February|March|April|June|July|August|September|October|November|December/)
    expect(words).not.toMatch(/\bsoon\b|\bwill\b|coming|launch|guarantee|promise|predict|profit|win rate/i)
    expect(ROADMAP_NOTE).toMatch(/no dates/i)
  })

  it('still marks every planned item "Not in this build", in words', () => {
    expect(screen).toContain('status={it.status}')
    expect(screen).toContain('{status}')
  })
})
