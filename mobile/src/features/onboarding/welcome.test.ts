import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { CHALLENGE_INTRO, onboardingStatusBar, pricesAsOf, WELCOME_FOOTNOTE } from './welcome'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

describe('welcome status bar (A-03)', () => {
  it('light icons on the dark welcome, dark icons on the white challenge step', () => {
    expect(onboardingStatusBar('welcome')).toBe('light')
    expect(onboardingStatusBar('challenge')).toBe('dark')
  })

  it('the onboarding screen sets the status bar from that rule', () => {
    const src = read('src/features/onboarding/onboarding-screen.tsx')
    expect(src).toMatch(/<StatusBar[^>]*style=\{onboardingStatusBar\(step\)\}/)
  })
})

describe('welcome footnote and price time (A-20)', () => {
  it('no longer promises a swap, and keeps the past-results notice', () => {
    expect(WELCOME_FOOTNOTE).not.toMatch(/swap|coming soon/i)
    expect(WELCOME_FOOTNOTE).toMatch(/Past results don.t guarantee future results/)
    expect(WELCOME_FOOTNOTE).toMatch(/Paper trading by default/)
  })

  it('prices carry the time of the oldest quote shown, in UTC', () => {
    // 2026-12-13 04:05 UTC and 04:12 UTC: the line must not claim the newer time for all three.
    const a = Date.UTC(2026, 11, 13, 4, 5) / 1000
    const b = Date.UTC(2026, 11, 13, 4, 12) / 1000
    expect(pricesAsOf([b, a, b])).toBe('as of 04:05 UTC')
  })

  it('says nothing until a quote has arrived', () => {
    expect(pricesAsOf([])).toBeNull()
    expect(pricesAsOf([undefined, undefined])).toBeNull()
    expect(pricesAsOf([Number.NaN])).toBeNull()
  })

  it('the welcome screen shows the footnote and the time', () => {
    const src = read('src/features/onboarding/onboarding-screen.tsx')
    expect(src).toMatch(/WELCOME_FOOTNOTE/)
    expect(src).toMatch(/pricesAsOf\(/)
    expect(src).not.toMatch(/spot swap/)
  })
})

describe('challenge step: one skip, one question (A-18)', () => {
  it('the step title is not a second question', () => {
    expect(CHALLENGE_INTRO.title).not.toMatch(/\?/)
    expect(CHALLENGE_INTRO.body).not.toMatch(/or skip/)
  })

  it('onboarding keeps its own Skip and hides the card skip', () => {
    const src = read('src/features/onboarding/onboarding-screen.tsx')
    expect(src).toMatch(/<ChallengeCard[^>]*allowSkip=\{false\}/)
    expect(src).not.toMatch(/Up or down\? You decide\./)
  })

  it('the card still offers its skip elsewhere (Play) unless told not to', () => {
    const src = read('src/features/play/challenge-card.tsx')
    expect(src).toMatch(/allowSkip = true/)
    expect(src).toMatch(/allowSkip \? \(/)
  })
})
