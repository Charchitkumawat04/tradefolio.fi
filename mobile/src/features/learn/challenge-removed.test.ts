import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { entryRoute } from '@/features/onboarding/gate'

// T-PD-24 §1: the historical challenge is gone from the app. This replaces features/onboarding/welcome.test.ts, which
// tested the earlier onboarding's challenge step, footnote and price time; that screen and welcome.ts are removed.

const SRC = path.resolve(__dirname, '../..')
const exists = (rel: string) => fs.existsSync(path.join(SRC, rel))
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8')
const walk = (dir: string, out: string[] = []): string[] => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name)
    if (f.isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name)) out.push(p)
  }
  return out
}

describe('the challenge is removed', () => {
  it('the card, the earlier onboarding and its route are deleted', () => {
    expect(exists('features/play/challenge-card.tsx')).toBe(false)
    expect(exists('features/onboarding/onboarding-screen.tsx')).toBe(false)
    expect(exists('features/onboarding/welcome.ts')).toBe(false)
    expect(exists('app/onboarding.tsx')).toBe(false)
    expect(read('app/_layout.tsx')).not.toMatch(/name="onboarding"/)
  })

  it('no code uses the card, its hooks or its stored list', () => {
    const hits = walk(SRC).filter((f) =>
      /ChallengeCard|useNextChallenge|useReveal|seenChallenges|newAttemptId/.test(fs.readFileSync(f, 'utf8')),
    )
    expect(hits.map((f) => path.relative(SRC, f))).toEqual([])
  })

  it('no route leads to the earlier onboarding', () => {
    expect(entryRoute({ onboarded: false, onboardingV1Done: true })).toBe('/discover')
    expect(entryRoute({ onboarded: false, onboardingV1Done: false })).toBe('/welcome')
    const hits = walk(SRC).filter((f) => /['"]\/onboarding['"]/.test(fs.readFileSync(f, 'utf8')))
    expect(hits.map((f) => path.relative(SRC, f))).toEqual([])
  })

  it('no app sentence mentions a challenge (Play, Profile, the paywall, methodology, roadmap, onboarding)', () => {
    const files = [
      'features/play/play-screen.tsx',
      'features/profile/profile-screen.tsx',
      'features/profile/methodology-screen.tsx',
      'features/profile/roadmap.ts',
      'features/discipline/paywall.tsx',
      'features/onboarding/copy.ts',
      'features/onboarding/paradox-screen.tsx',
      ...fs.readdirSync(path.join(SRC, 'features/learn')).filter((f) => !f.includes('.test.')).map((f) => `features/learn/${f}`),
    ]
    for (const f of files) {
      if (!exists(f)) continue
      // comments are not shown; strip them, then look for the word in what is left
      const shown = read(f)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
      expect(shown, f).not.toMatch(/challenge/i)
    }
  })
})
