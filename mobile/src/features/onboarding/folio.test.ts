import { describe, expect, it } from 'vitest'

import { color } from '@/theme/tokens'

import { STEPS } from './copy'
import { faceShapes, FOLIO_MOODS, type FolioMood, folioSvg, MOODS, TONE } from './folio-art'
import { looksAtChoices, MOOD_BY_STEP, stepMood } from './folio-moods'

// T-PD-20: Folio's eight moods and where each shows (the table in docs/tasks/T-PD-20.md).

describe('T-PD-20 where each mood shows', () => {
  // Screen order of copy.ts: [question shown, after Check].
  const TABLE: [FolioMood, FolioMood | null][] = [
    ['hello', null], // 1 Welcome
    ['curious', 'calm'], // 2 Being wrong
    ['thinking', 'wink'], // 3 Effort
    ['curious', 'surprised'], // 4 Success
    ['thinking', 'proud'], // 5 Process over outcome
    ['curious', 'calm'], // 6 Learning
    ['surprised', 'wink'], // 7 Knowledge
    ['thinking', 'calm'], // 8 Historical probability
    ['curious', 'proud'], // 9 Discipline
    ['cheer', null], // 10 Ready
  ]

  it('every screen maps to the mood in the table, before and after Check', () => {
    expect(STEPS).toHaveLength(TABLE.length)
    STEPS.forEach((step, i) => {
      const [asked, checked] = TABLE[i]
      expect(MOOD_BY_STEP[step.id], step.id).toBeDefined()
      expect(stepMood(step.id, false), `${step.id} asked`).toBe(asked)
      expect(stepMood(step.id, true), `${step.id} checked`).toBe(checked ?? asked)
    })
  })

  it('the table has no screen the onboarding does not have, and a question always has an after-Check face', () => {
    expect(Object.keys(MOOD_BY_STEP).sort()).toEqual(STEPS.map((s) => s.id).sort())
    for (const step of STEPS) expect(!!MOOD_BY_STEP[step.id].checked, step.id).toBe(step.kind === 'q')
  })

  it('every mood in the table is one of the eight, and all eight are used', () => {
    const used = new Set(Object.values(MOOD_BY_STEP).flatMap((r) => (r.checked ? [r.asked, r.checked] : [r.asked])))
    for (const m of used) expect(FOLIO_MOODS).toContain(m)
    expect([...used].sort()).toEqual([...FOLIO_MOODS].sort())
  })

  it('Folio looks at the choices only while one is selected and not yet checked', () => {
    expect(looksAtChoices(null, false)).toBe(false)
    expect(looksAtChoices(0, false)).toBe(true)
    expect(looksAtChoices(1, false)).toBe(true)
    expect(looksAtChoices(1, true)).toBe(false)
  })
})

describe('T-PD-20 the drawing', () => {
  it('there are eight moods, each with its own face', () => {
    expect(FOLIO_MOODS).toHaveLength(8)
    expect(Object.keys(MOODS).sort()).toEqual([...FOLIO_MOODS].sort())
    const faces = FOLIO_MOODS.map((m) => JSON.stringify(faceShapes(m)))
    expect(new Set(faces).size).toBe(8)
  })

  it('each mood draws a complete picture that differs from the others', () => {
    const pictures = FOLIO_MOODS.map((m) => folioSvg(m))
    for (const svg of pictures) {
      expect(svg.startsWith('<svg ')).toBe(true)
      expect(svg.endsWith('</svg>')).toBe(true)
      expect(svg).not.toMatch(/NaN|undefined|filter|blur/)
    }
    expect(new Set(pictures).size).toBe(8)
  })

  it('only open-eyed moods blink', () => {
    const blinking = FOLIO_MOODS.filter((m) => MOODS[m].blinks).sort()
    expect(blinking).toEqual(['curious', 'surprised', 'thinking', 'wink'])
    for (const m of FOLIO_MOODS) {
      const open = MOODS[m].eyes.some((e) => e === 'round' || e === 'wide' || e === 'up')
      expect(MOODS[m].blinks, m).toBe(open)
    }
  })

  it('the hood greens are the app tokens', () => {
    expect(TONE.hood).toBe(color.brand)
    expect(TONE.hoodDark).toBe(color.brandPressed)
    expect(TONE.hoodLight).toBe(color.up)
  })
})
