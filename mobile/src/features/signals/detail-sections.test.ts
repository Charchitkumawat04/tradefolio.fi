import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { detailSections, liveRecordSummary, plansToRender } from './detail-sections'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

describe('signal detail order (T-A5-18 item 4)', () => {
  // T-DT-07 (SIMPLE_CHANGES.md §2.2): "Chart key" joins the disclosures under "More"; the chart and practice links go.
  it('two plans: what triggered, plan tabs, chart, the selected plan, then the disclosures, the order panel and one disclaimer', () => {
    expect(detailSections(2).map((s) => s.key)).toEqual([
      'header',
      'grade',
      'plan_tabs',
      'chart',
      'plan',
      'past',
      'context',
      'live',
      'chart_key',
      'order',
      'disclaimer',
    ])
  })

  it('one plan: no tabs', () => {
    const keys = detailSections(1).map((s) => s.key)
    expect(keys).not.toContain('plan_tabs')
    expect(keys.slice(0, 4)).toEqual(['header', 'grade', 'chart', 'plan'])
  })

  it('"How this plan did before", "Market context", "Live record" and "Chart key" are disclosures, closed by default', () => {
    const disclosures = detailSections(2).filter((s) => s.disclosure)
    expect(disclosures.map((s) => s.key)).toEqual(['past', 'context', 'live', 'chart_key'])
    for (const d of disclosures) expect(d.openByDefault, d.key).toBe(false)
  })

  it('the disclaimer is last and there is exactly one', () => {
    const s = detailSections(2)
    expect(s.filter((x) => x.key === 'disclaimer')).toHaveLength(1)
    expect(s[s.length - 1]!.key).toBe('disclaimer')
  })

  it('the screen renders the sections in that order and nothing opens by default', () => {
    const src = read('src/features/signals/signal-screen.tsx')
    expect(src).not.toMatch(/defaultOpen/)
    const order = [
      '<PlanLevels',
      'title="How this plan did before"',
      'title="Market context"',
      'title="Live record"',
      'title="Chart key"',
      '<PaperOrderCard',
    ]
    let at = -1
    for (const marker of order) {
      const i = src.indexOf(marker, at + 1)
      expect(i, marker).toBeGreaterThan(at)
      at = i
    }
  })
})

describe('only the selected plan is shown (T-A5-18 item 4.5)', () => {
  const variants = [{ id: 'p1' }, { id: 'p2' }]

  it('returns the one plan the tabs select, with its number', () => {
    expect(plansToRender(variants, 0)).toEqual([{ index: 0, number: 1, variant: variants[0] }])
    expect(plansToRender(variants, 1)).toEqual([{ index: 1, number: 2, variant: variants[1] }])
  })

  it('clamps a stale index, and never returns more than one plan', () => {
    expect(plansToRender(variants, 5)).toHaveLength(1)
    expect(plansToRender(variants, 5)[0]!.number).toBe(2)
    expect(plansToRender([variants[0]!], 0)).toHaveLength(1)
  })

  it('the screen renders the plan levels and the past results once, not once per plan', () => {
    const src = read('src/features/signals/signal-screen.tsx')
    expect(src.match(/<PlanLevels/g)).toHaveLength(1)
    expect(src.match(/<PastResults/g)).toHaveLength(1)
    expect(src.match(/group\.variants\.map/g)?.length ?? 0).toBeLessThanOrEqual(1) // the plan tabs only
  })
})

describe('live record summary', () => {
  it('states the unit and the window, including the zero state (T-A5-20 TXT04)', () => {
    expect(liveRecordSummary(0)).toBe('none in the latest 200')
    expect(liveRecordSummary(1)).toBe('1 plan result · latest 200')
    expect(liveRecordSummary(7)).toBe('7 plan results · latest 200')
  })
})

describe('one disclaimer per screen (T-A5-18)', () => {
  it('the detail screen shows the notice once and no "Before you act" card', () => {
    const src = read('src/features/signals/signal-screen.tsx')
    expect(src.match(/SIGNAL_NOTICE/g)).toHaveLength(2) // the import and the one line
    expect(src).not.toContain('Before you act')
  })

  it('each Discover row carries the short notice (T-A5-20 TXT03); Discover keeps the full text once, after Markets', () => {
    const card = read('src/features/signals/signal-card.tsx')
    expect(card).not.toMatch(/\bSIGNAL_NOTICE\b/)
    expect(card).toMatch(/CARD_NOTICE/)
    // T-DT-07 (SIMPLE_CHANGES.md §2.1): the full notice moved from the end of the feed to the foot of Discover.
    expect(read('src/features/signals/signal-feed.tsx')).not.toMatch(/\bSIGNAL_NOTICE\b/)
    const discover = read('src/features/discover/discover-screen.tsx')
    expect(discover.match(/SIGNAL_NOTICE/g)).toHaveLength(2) // the import and the one line
  })

  it('the card no longer repeats the plan levels', () => {
    const card = read('src/features/signals/signal-card.tsx')
    expect(card).not.toMatch(/planLine/)
  })

  it('Profile has no Premium card', () => {
    const src = read('src/features/profile/profile-screen.tsx')
    expect(src).not.toMatch(/Premium intelligence|Deeper research, later/)
  })
})
