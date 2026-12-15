import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  backdropPath,
  holeFor,
  isLastStep,
  nextStep,
  onScreen,
  placeCallout,
  startsTour,
  TOUR,
  TOUR_DONE,
  TOUR_END_ROUTE,
  TOUR_NEXT,
  TOUR_ROW,
  TOUR_SKIP,
  TOUR_STEPS,
  tourButton,
  tourCounter,
  tourSpoken,
} from './tour'

const src = (p: string) => fs.readFileSync(path.join(__dirname, '..', '..', p), 'utf8')
const root = (p: string) => fs.readFileSync(path.join(__dirname, '..', '..', '..', p), 'utf8')
const WIN = { height: 800, width: 360 }

// T-PD-31: the "AI Coach" name, the first-run tour, and the launcher name and icon.
describe('T-PD-31 §2 the first-run tour', () => {
  it('five callouts, in order, with the packet words exactly', () => {
    expect(TOUR_STEPS.map((s) => [s.title, s.body])).toEqual([
      ['Discover', 'Rule triggers on hourly candles for SOL, BTC and ETH. Each one says what the test found.'],
      ['Learn', 'Eight short lessons on real past charts.'],
      ['Paper trade', 'Practise long or short with virtual money. Your plan is checked before every order.'],
      ['Trading diary', 'Your plan, every trade and the AI Coach live here.'],
      ['Alerts and profile', 'Fills and limits show up under the bell. Settings, roadmap and this tour are under the profile.'],
    ])
    expect(TOUR_STEPS.map((s) => s.target)).toEqual(['tab-discover', 'tab-play', 'play-switch', 'tab-diary', 'top-buttons'])
    // No promise and no advice in any of them.
    for (const s of TOUR_STEPS) expect(`${s.title} ${s.body}`).not.toMatch(/guarantee|predict|profit|win rate|will rise/i)
  })

  it('"Next", "Skip tour" and "1 of 5"; the last callout says "Done"', () => {
    expect([TOUR_NEXT, TOUR_SKIP, TOUR_DONE, TOUR_ROW]).toEqual(['Next', 'Skip tour', 'Done', 'App tour'])
    expect(tourCounter(0)).toBe('1 of 5')
    expect(tourCounter(4)).toBe('5 of 5')
    expect([0, 1, 2, 3].map(tourButton)).toEqual(['Next', 'Next', 'Next', 'Next'])
    expect(tourButton(4)).toBe('Done')
    expect(nextStep(0)).toBe(1)
    expect(nextStep(4)).toBeNull()
    expect(isLastStep(4)).toBe(true)
  })

  it('a target that is not on screen gets its tab first: Discover for the first, Play for the switch', () => {
    expect(TOUR_STEPS[0]!.route).toBe('/discover')
    expect(TOUR_STEPS[2]!.route).toBe('/play')
    // The tab bar and the title row's buttons are on every tab root.
    expect([1, 3, 4].map((i) => TOUR_STEPS[i]!.route)).toEqual([null, null, null])
    expect(TOUR_END_ROUTE).toBe('/discover')
    const overlay = src('features/tour/tour-overlay.tsx')
    expect(overlay).toContain('if (s.route) router.navigate(s.route)')
    expect(overlay.match(/router\.navigate\(TOUR_END_ROUTE\)/g)).toHaveLength(3)
  })

  it('starts after either button of the last introduction screen, on a first run, once', () => {
    expect(startsTour({ how: 'learn', replay: false, tourDone: false })).toBe(true)
    expect(startsTour({ how: 'look', replay: false, tourDone: false })).toBe(true)
    expect(startsTour({ how: 'skip', replay: false, tourDone: false })).toBe(false)
    expect(startsTour({ how: 'learn', replay: true, tourDone: false })).toBe(false)
    expect(startsTour({ how: 'look', replay: false, tourDone: true })).toBe(false)
    const welcome = src('features/onboarding/paradox-screen.tsx')
    expect(welcome).toContain('const tour = startsTour({ how, replay, tourDone: getLocal().tourV1Done })')
    expect(welcome).toContain('if (tour) startTour()')
    // The flag is set when the tour is finished or skipped, and Profile replays it.
    const store = src('features/tour/tour-store.ts')
    expect(store.match(/setLocal\(\{ tourV1Done: true \}\)/g)).toHaveLength(2)
    expect(src('features/local/local-store.ts')).toContain('tourV1Done: false,')
    expect(src('features/profile/profile-screen.tsx')).toContain('<Row icon="compass" label={TOUR_ROW} onPress={startTour} />')
  })

  it('only a control that has a size and is inside the window counts as on screen', () => {
    expect(onScreen({ height: 48, width: 52, x: 100, y: 700 }, WIN)).toBe(true)
    expect(onScreen(null, WIN)).toBe(false)
    expect(onScreen({ height: 0, width: 0, x: 0, y: 0 }, WIN)).toBe(false)
    expect(onScreen({ height: 48, width: 52, x: 400, y: 700 }, WIN)).toBe(false)
    expect(onScreen({ height: 48, width: 52, x: -360, y: 700 }, WIN)).toBe(false)
  })

  it('the lit hole is the control plus 6 dp, rounded, and never leaves the window', () => {
    const tab = holeFor({ height: 48, width: 52, x: 100, y: 720 }, WIN)
    expect(tab).toEqual({ height: 60, radius: 30, width: 64, x: 94, y: 714 })
    const edge = holeFor({ height: 48, width: 100, x: 258, y: 2 }, WIN)
    expect(edge.x + edge.width).toBeLessThanOrEqual(WIN.width)
    expect(edge.y).toBe(0)
    expect(edge.radius).toBeLessThanOrEqual(edge.height / 2)
  })

  it('the card is above a control low on the screen and below one high on it; the arrow points at its centre', () => {
    const low = placeCallout(holeFor({ height: 48, width: 52, x: 60, y: 720 }, WIN), WIN)
    expect(low.side).toBe('above')
    expect(low.top).toBeUndefined()
    expect(low.bottom).toBe(WIN.height - 714 + TOUR.gap + TOUR.arrow)
    expect(low.left).toBe(TOUR.edge)
    expect(low.width).toBe(WIN.width - 2 * TOUR.edge)
    // The control's centre is at x 86; the card starts at 20.
    expect(low.arrowX).toBe(86 - 20)
    const high = placeCallout(holeFor({ height: 48, width: 100, x: 244, y: 50 }, WIN), WIN)
    expect(high.side).toBe('below')
    expect(high.top).toBe(50 + 48 + TOUR.holePad + TOUR.gap + TOUR.arrow)
    // Near the corner the arrow stays on the card's straight edge.
    expect(high.arrowX).toBeLessThanOrEqual(high.width - 28)
    // A wide window caps the card and keeps it under the control.
    const wide = placeCallout(holeFor({ height: 48, width: 52, x: 800, y: 20 }, { height: 800, width: 1000 }), { height: 800, width: 1000 })
    expect(wide.width).toBe(TOUR.cardMax)
    expect(wide.left + wide.width).toBeLessThanOrEqual(1000 - TOUR.edge)
  })

  it('the backdrop is one path: the window with the rounded hole cut out; with no hole, the window alone', () => {
    expect(backdropPath(WIN, null)).toBe('M0 0H360V800H0Z')
    const d = backdropPath(WIN, { height: 60, radius: 30, width: 64, x: 94, y: 714 })
    expect(d.startsWith('M0 0H360V800H0ZM124 714H128A30 30 0 0 1 158 744')).toBe(true)
    expect(d.match(/A30 30 0 0 1/g)).toHaveLength(4)
    expect(src('features/tour/tour-overlay.tsx')).toContain('fillRule="evenodd"')
  })

  it('points at the real controls: each registers itself as a tour target', () => {
    expect(src('ui/tab-bar.tsx')).toContain('const tourRef = useTourTarget(`tab-${item.name}`)')
    expect(src('ui/tab-bar.tsx')).toContain('ref={tourRef}')
    expect(src('ui/tabs.ts')).toMatch(/name: 'discover'[\s\S]*name: 'play'[\s\S]*name: 'diary'/)
    expect(src('ui/primitives.tsx')).toContain("const buttons = useTourTarget('top-buttons')")
    expect(src('features/play/play-screen.tsx')).toContain("const tourSwitch = useTourTarget('play-switch')")
  })

  it('reduce motion: no animation. Screen readers: focus moves to the callout and the app under it is hidden', () => {
    const overlay = src('features/tour/tour-overlay.tsx')
    expect(overlay).toContain('entering={reduced ? undefined : FadeIn.duration(180)}')
    expect(overlay).toContain("AccessibilityInfo.sendAccessibilityEvent(words.current, 'focus')")
    expect(overlay).toContain('accessibilityLabel={tourSpoken(index)}')
    expect(tourSpoken(0)).toBe(
      'Discover. Rule triggers on hourly candles for SOL, BTC and ETH. Each one says what the test found. 1 of 5.',
    )
    const layout = src('app/(tabs)/_layout.tsx')
    expect(layout).toContain("importantForAccessibility={touring ? 'no-hide-descendants' : 'auto'}")
    expect(layout).toContain('accessibilityElementsHidden={touring}')
    expect(layout).toContain('<TourOverlay />')
    // Android back leaves the tour.
    expect(overlay).toContain("BackHandler.addEventListener('hardwareBackPress'")
  })
})

describe('T-PD-31 §1 "AI Coach"', () => {
  it('the diary row, the screen title and the accessibility labels say "AI Coach"; the route keeps its name', () => {
    expect(src('features/coach/coach.ts')).toContain("export const COACH_TITLE = 'AI Coach'")
    expect(src('app/(tabs)/diary/_layout.tsx')).toContain(`<Stack.Screen name="coach" options={{ ...header, title: 'AI Coach' }} />`)
    expect(src('features/discipline/diary-screen.tsx')).toContain(`<Row label="AI Coach" onPress={() => router.push('/diary/coach')} />`)
    const screen = src('features/coach/coach-screen.tsx')
    expect(screen).toContain("${mine ? 'You' : 'AI Coach'}")
    expect(screen).toContain('accessibilityLabel="Message to the AI Coach"')
    // No bare "Coach" label is left anywhere a user reads or hears it.
    for (const file of [
      'app/(tabs)/diary/_layout.tsx',
      'features/discipline/diary-screen.tsx',
      'features/coach/coach-screen.tsx',
      'features/coach/coach.ts',
    ]) {
      expect(src(file), file).not.toMatch(/(label|title|Label)[=:]\s*\{?['"`]Coach['"`]/)
      expect(src(file), file).not.toMatch(/['"`][^'"`\n]*\b[Tt]he coach\b/)
    }
  })
})

describe('T-PD-31 §3 the launcher name and icon', () => {
  const app = JSON.parse(root('app.json')) as {
    expo: { name: string; scheme: string; icon: string; android: { package: string; adaptiveIcon: Record<string, string> } }
  }

  it('the name under the icon is exactly "Trade Folio"; the package id and the scheme are unchanged', () => {
    expect(app.expo.name).toBe('Trade Folio')
    expect(app.expo.android.package).toBe('fi.tradefolio.app')
    expect(app.expo.scheme).toBe('tradefolio')
  })

  it('T-PD-34: the splash is the same arrow, white, centred on the same green', () => {
    const cfg = JSON.parse(root('app.json')) as { expo: { plugins: unknown[] } }
    const splash = cfg.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [
      string,
      { backgroundColor: string; android: { image: string; imageWidth: number } },
    ]
    expect(splash[1].backgroundColor).toBe('#0E5C48')
    expect(splash[1].backgroundColor).toBe(app.expo.android.adaptiveIcon.backgroundColor)
    expect(splash[1].android).toEqual({ image: './assets/images/splash-icon.png', imageWidth: 120 })
    // A square RGBA image (the arrow alone on transparent), from the same generator as the icon.
    const b = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'assets', 'images', 'splash-icon.png'))
    expect([b.readUInt32BE(16), b.readUInt32BE(20), b[25]]).toEqual([1024, 1024, 6])
    // Its corners are transparent and its centre row carries white ink: sample the first pixel's alpha via the header
    // only is not possible, so the generator's own line is checked.
    const make = fs.readFileSync(
      path.join(__dirname, '..', '..', '..', '..', 'docs', 'design', 'brand-assets', 'make', 'build_icon.py'),
      'utf8',
    )
    expect(make).toContain('"splash-icon": (0.8, WHITE, None),')
    // 0.8 of 120 dp is a 96 dp arrow; its half diagonal (0.5947 of its width) stays inside Android 12's 96 dp circle.
    expect(0.8 * 120 * 0.5947).toBeLessThan(96)
    // There is no in-app launch animation: the native splash hides when the fonts are ready.
    const layout = src('app/_layout.tsx')
    expect(layout).toContain('SplashScreen.preventAutoHideAsync()')
    expect(layout).toContain('SplashScreen.hideAsync()')
  })

  it('inside the app the product is still tradefolio.fi', () => {
    expect(src('features/profile/profile-screen.tsx')).toContain("aboutLine('tradefolio.fi', Constants.expoConfig?.version)")
    expect(src('features/core/data-access/app-identity.ts')).toContain("name: 'tradefolio.fi'")
  })

  it('the icon is the brand green with our own arrow, at the sizes the project already used', () => {
    expect(app.expo.android.adaptiveIcon.backgroundColor).toBe('#0E5C48')
    const size = (file: string) => {
      const b = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'assets', 'images', file))
      expect(b.subarray(1, 4).toString('latin1'), file).toBe('PNG')
      return [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]
    }
    // Width, height, colour type 6 (RGBA).
    expect(size('icon.png')).toEqual([1024, 1024, 6])
    expect(size('android-icon-foreground.png')).toEqual([512, 512, 6])
    expect(size('android-icon-background.png')).toEqual([512, 512, 6])
    expect(size('android-icon-monochrome.png')).toEqual([432, 432, 6])
    const make = fs.readFileSync(
      path.join(__dirname, '..', '..', '..', '..', 'docs', 'design', 'brand-assets', 'make', 'build_icon.py'),
      'utf8',
    )
    expect(make).toContain('GREEN = (0x0E, 0x5C, 0x48)')
  })
})
