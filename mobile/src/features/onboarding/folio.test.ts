import { describe, expect, it } from 'vitest'

import { color } from '@/theme/tokens'

import { pickedWrong, type QuestionStep, STEPS, stepBubble } from './copy'
import { BOX, deepStageSvg, faceShapes, FOLIO_MOODS, type FolioMood, folioSvg, MOODS, TONE } from './folio-art'
import { looksAtChoices, MOOD_BY_STEP, stepMood, WRONG_PICK_MOOD } from './folio-moods'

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

  it('every mood in the table is one of the first eight, all eight are used, and oops is not in the table', () => {
    const used = new Set(Object.values(MOOD_BY_STEP).flatMap((r) => (r.checked ? [r.asked, r.checked] : [r.asked])))
    for (const m of used) expect(FOLIO_MOODS).toContain(m)
    expect([...used].sort()).toEqual(FOLIO_MOODS.filter((m) => m !== 'oops').sort())
  })

  it('Folio looks at the choices only while one is selected and not yet checked', () => {
    expect(looksAtChoices(null, false)).toBe(false)
    expect(looksAtChoices(0, false)).toBe(true)
    expect(looksAtChoices(1, false)).toBe(true)
    expect(looksAtChoices(1, true)).toBe(false)
  })
})

describe('T-PD-20 addendum: a wrong pick', () => {
  const questions = STEPS.filter((s): s is QuestionStep => s.kind === 'q')
  const other = (s: QuestionStep) => (s.right === 0 ? 1 : 0)

  it('on every question, the wrong choice after Check selects oops and the wrong-answer callout', () => {
    expect(questions).toHaveLength(8)
    expect(WRONG_PICK_MOOD).toBe('oops')
    for (const s of questions) {
      const wrong = pickedWrong(s, other(s), true)
      expect(wrong, s.id).toBe(true)
      expect(stepMood(s.id, true, wrong), s.id).toBe('oops')
      expect(stepBubble(s, true, other(s)), s.id).toBe(s.wrong)
      expect(s.wrong).not.toBe(s.answer)
    }
  })

  it('the right choice keeps the mood of the table and the right-answer callout', () => {
    for (const s of questions) {
      const wrong = pickedWrong(s, s.right, true)
      expect(wrong, s.id).toBe(false)
      expect(stepMood(s.id, true, wrong), s.id).toBe(MOOD_BY_STEP[s.id].checked)
      expect(stepBubble(s, true, s.right), s.id).toBe(s.answer)
    }
  })

  it('nothing is wrong before Check, and the welcome and the end never show oops', () => {
    for (const s of questions) {
      expect(pickedWrong(s, other(s), false), s.id).toBe(false)
      expect(stepMood(s.id, false, false), s.id).toBe(MOOD_BY_STEP[s.id].asked)
      expect(stepBubble(s, false, other(s)), s.id).toBe(s.bubble)
    }
    expect(stepMood('welcome', true, true)).toBe('hello')
    expect(stepMood('ready', true, true)).toBe('cheer')
  })

  it('oops is drawn kindly: open eyes, worried brows, a small mouth, a sweat drop, the head tilted the other way', () => {
    expect(MOODS.oops.eyes).toEqual(['round', 'round'])
    expect(MOODS.oops.brows).toBe('worried')
    expect(MOODS.oops.mouth).toBe('wobble')
    expect(MOODS.oops.tilt).toBe(-MOODS.curious.tilt)
    expect(JSON.stringify(faceShapes('oops'))).toContain(TONE.sweat)
    for (const m of FOLIO_MOODS.filter((x) => x !== 'oops')) expect(JSON.stringify(faceShapes(m)), m).not.toContain(TONE.sweat)
  })
})

describe('T-PD-20 addendum: the crop and the stage', () => {
  it('the head crop is a square on the head with the badge just in view', () => {
    const { x, y, w } = BOX.head
    expect(w).toBeLessThan(BOX.full.w)
    // The whole hood (48 to 192 across) and the leaf are inside; the badge (150 to 185 down) is cut by the lower edge.
    expect(x).toBeLessThanOrEqual(48)
    expect(x + w).toBeGreaterThanOrEqual(192)
    expect(y).toBeLessThanOrEqual(8)
    expect(y + w).toBeGreaterThan(151)
    expect(y + w).toBeLessThan(185)
    expect(folioSvg('oops', 96, 'head')).toContain(`viewBox="${x} ${y} ${w} ${w}"`)
    expect(folioSvg('oops', 96)).toContain('viewBox="0 0 240 240"')
  })

  it('the deep stage runs from dark at the top to lighter at the bottom', () => {
    const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16)
    expect(lum(TONE.stageDeepTop)).toBeLessThan(lum(TONE.stageDeepBottom))
    const svg = deepStageSvg(240)
    expect(svg.indexOf(TONE.stageDeepTop)).toBeLessThan(svg.indexOf(TONE.stageDeepBottom))
    expect(svg).toContain('y1="0" x2="0" y2="1"')
  })
})

describe('T-PD-20 the drawing', () => {
  it('there are nine moods (eight and oops), each with its own face', () => {
    expect(FOLIO_MOODS).toHaveLength(9)
    expect(Object.keys(MOODS).sort()).toEqual([...FOLIO_MOODS].sort())
    const faces = FOLIO_MOODS.map((m) => JSON.stringify(faceShapes(m)))
    expect(new Set(faces).size).toBe(9)
  })

  it('each mood draws a complete picture that differs from the others', () => {
    const pictures = FOLIO_MOODS.map((m) => folioSvg(m))
    for (const svg of pictures) {
      expect(svg.startsWith('<svg ')).toBe(true)
      expect(svg.endsWith('</svg>')).toBe(true)
      expect(svg).not.toMatch(/NaN|undefined|filter|blur/)
    }
    expect(new Set(pictures).size).toBe(9)
  })

  it('only open-eyed moods blink', () => {
    const blinking = FOLIO_MOODS.filter((m) => MOODS[m].blinks).sort()
    expect(blinking).toEqual(['curious', 'oops', 'surprised', 'thinking', 'wink'])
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
