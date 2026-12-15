// T-PD-31 §2: the first-run tour, shown once after the introduction (/welcome) and replayed from Profile, "App tour".
// Five callouts, one at a time, each pointing at the real control. This file is the copy and the arithmetic; pure.

/** The controls a callout points at. Each registers itself with `useTourTarget` (ui/tour-target.ts). */
export type TourTargetId = 'tab-discover' | 'tab-play' | 'play-switch' | 'tab-diary' | 'top-buttons'

export interface TourStep {
  target: TourTargetId
  title: string
  body: string
  /** The tab that must be in front for the target to be on screen; null when any tab shows it. */
  route: '/discover' | '/play' | null
}

/** The words are fixed by docs/tasks/T-PD-31.md. */
export const TOUR_STEPS: readonly TourStep[] = [
  {
    body: 'Rule triggers on hourly candles for SOL, BTC and ETH. Each one says what the test found.',
    route: '/discover',
    target: 'tab-discover',
    title: 'Discover',
  },
  { body: 'Eight short lessons on real past charts.', route: null, target: 'tab-play', title: 'Learn' },
  {
    body: 'Practise long or short with virtual money. Your plan is checked before every order.',
    route: '/play',
    target: 'play-switch',
    title: 'Paper trade',
  },
  {
    body: 'Your plan, every trade and the AI Coach live here.',
    route: null,
    target: 'tab-diary',
    title: 'Trading diary',
  },
  {
    body: 'Fills and limits show up under the bell. Settings, roadmap and this tour are under the profile.',
    // The bell and the profile button are on the title row of every tab root, so no tab change is needed.
    route: null,
    target: 'top-buttons',
    title: 'Alerts and profile',
  },
]

export const TOUR_NEXT = 'Next'
/** The last callout has no next one, so its button says so. */
export const TOUR_DONE = 'Done'
export const TOUR_SKIP = 'Skip tour'
/** The replay row in Profile, under About. */
export const TOUR_ROW = 'App tour'
/** Where the app is when the tour ends, finished or skipped. */
export const TOUR_END_ROUTE = '/discover'

/** "1 of 5". */
export const tourCounter = (i: number) => `${i + 1} of ${TOUR_STEPS.length}`
export const isLastStep = (i: number) => i === TOUR_STEPS.length - 1
export const tourButton = (i: number) => (isLastStep(i) ? TOUR_DONE : TOUR_NEXT)
/** What a screen reader hears when focus lands on a callout. */
export const tourSpoken = (i: number) => `${TOUR_STEPS[i]!.title}. ${TOUR_STEPS[i]!.body} ${tourCounter(i)}.`

/** The step after `i`, or null when the tour is over. */
export const nextStep = (i: number): number | null => (isLastStep(i) ? null : i + 1)

/**
 * The tour starts after the introduction when it ended on one of the last screen's two buttons, on a first run, and
 * the tour has not been finished or skipped on this device. Skip on the introduction, or a replay of it, starts nothing.
 */
export function startsTour(o: { how: 'learn' | 'look' | 'skip'; replay: boolean; tourDone: boolean }): boolean {
  return o.how !== 'skip' && !o.replay && !o.tourDone
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** dp. The lit hole is this much larger than the control on every side; the arrow is this tall. */
export const TOUR = { arrow: 10, cardMax: 360, edge: 20, gap: 6, holePad: 6, holeRadius: 30 } as const

/** A measured rect counts when it has a size and lies inside the window (a screen that is not in front does not). */
export function onScreen(r: Rect | null, win: { width: number; height: number }): r is Rect {
  if (!r) return false
  if (!(r.width > 0 && r.height > 0)) return false
  return r.x >= 0 && r.y >= 0 && r.x + r.width <= win.width + 1 && r.y + r.height <= win.height + 1
}

/** The lit hole around a control: padded, kept inside the window, with fully rounded ends up to a limit. */
export function holeFor(target: Rect, win: { width: number; height: number }): Rect & { radius: number } {
  const x = Math.max(0, target.x - TOUR.holePad)
  const y = Math.max(0, target.y - TOUR.holePad)
  const width = Math.min(win.width, target.x + target.width + TOUR.holePad) - x
  const height = Math.min(win.height, target.y + target.height + TOUR.holePad) - y
  return { height, radius: Math.min(TOUR.holeRadius, height / 2, width / 2), width, x, y }
}

export interface CalloutPlace {
  /** The card is above a control in the lower half of the window and below one in the upper half. */
  side: 'above' | 'below'
  left: number
  width: number
  /** Set for `below`: the card's top edge. */
  top?: number
  /** Set for `above`: the distance from the window's bottom to the card's bottom edge. */
  bottom?: number
  /** The arrow's centre, from the card's left edge; it points at the control's centre and stays off the corners. */
  arrowX: number
}

/** Where the callout card goes for a lit hole. The card never leaves the window's side margins. */
export function placeCallout(hole: Rect, win: { width: number; height: number }): CalloutPlace {
  const width = Math.min(TOUR.cardMax, win.width - 2 * TOUR.edge)
  const cx = hole.x + hole.width / 2
  const left = clamp(cx - width / 2, TOUR.edge, win.width - TOUR.edge - width)
  const arrowX = clamp(cx - left, 28, width - 28)
  const off = TOUR.gap + TOUR.arrow
  return hole.y + hole.height / 2 > win.height / 2
    ? { arrowX, bottom: win.height - hole.y + off, left, side: 'above', width }
    : { arrowX, left, side: 'below', top: hole.y + hole.height + off, width }
}

/** The dimmed backdrop as one SVG path: the whole window with the rounded hole cut out (even-odd fill). */
export function backdropPath(win: { width: number; height: number }, hole: (Rect & { radius: number }) | null): string {
  const all = `M0 0H${n(win.width)}V${n(win.height)}H0Z`
  if (!hole) return all
  const { x, y, width: w, height: h, radius: r } = hole
  return (
    `${all}M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}` +
    `A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}` +
    `V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`
  )
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const n = (v: number) => String(Math.round(v * 100) / 100)
