// What the app does now, and what is in the code or planned but does not work in this build (T-A5-12 item 24;
// T-PD-25 §3). Profile does not link the features that do not work; the Roadmap screen lists them under "Next" and
// "Later", each marked "Not in this build". The routes and screens are kept, nothing is deleted. No third-party
// exchange or wallet names (ADR 0003 §6). No dates and no promises: every line says what is true today.

export const PROFILE_FEATURES = {
  connectApps: false,
  futuresRow: false,
  notifications: false,
} as const

export const NOT_IN_BUILD = 'Not in this build'

/** `next`: partly built and switched off. `later`: planned, not built. */
export type RoadmapWhen = 'next' | 'later'

export interface RoadmapItem {
  id: 'alerts' | 'futures' | 'apps' | 'swap'
  title: string
  detail: string
  status: typeof NOT_IN_BUILD
  when: RoadmapWhen
}

export const ROADMAP: readonly RoadmapItem[] = [
  {
    detail: 'An opt-in notice when a rule triggers. Nothing is scheduled or sent yet.',
    id: 'alerts',
    status: NOT_IN_BUILD,
    title: 'Signal alerts',
    when: 'next',
  },
  {
    detail: 'Open perpetual positions in your wallet, read-only. The screen exists but is not connected to real data.',
    id: 'futures',
    status: NOT_IN_BUILD,
    title: 'Futures view',
    when: 'next',
  },
  {
    detail: 'A read-only import of your positions from other apps, to compare them with signals.',
    id: 'apps',
    status: NOT_IN_BUILD,
    title: 'Connect your trading apps',
    when: 'later',
  },
  {
    detail: 'Spot swaps from your own wallet, signed by you. It is in security review and switched off.',
    id: 'swap',
    status: NOT_IN_BUILD,
    title: 'In-app swap',
    when: 'next',
  },
]

export interface NowItem {
  id: 'signals' | 'paper' | 'plan' | 'diary' | 'learn' | 'kill-switch'
  title: string
  detail: string
}

/** T-PD-25 §3: what works in this build. Each line repeats what its own screen already says. */
export const IN_APP_NOW: readonly NowItem[] = [
  {
    detail: 'Rule triggers on completed hourly candles, each with its evidence grade.',
    id: 'signals',
    title: 'Signals on hourly candles',
  },
  {
    detail: 'Trades with virtual money, from a signal or from your own idea.',
    id: 'paper',
    title: 'Paper trading',
  },
  {
    detail: 'Your size, stop, limits, hours and rules. Paper orders are checked against them before they are placed.',
    id: 'plan',
    title: 'Plan and pre-trade check',
  },
  {
    detail: 'For each paper trade: whether the plan was followed, and the result after costs.',
    id: 'diary',
    title: 'Trading diary',
  },
  {
    detail: 'Trading concepts shown on real past charts.',
    id: 'learn',
    title: 'Learn',
  },
  {
    detail: 'The only way to restart a paper journey. The journey it ends stays on the record.',
    id: 'kill-switch',
    title: 'Kill switch',
  },
]

/** The three sections of the Roadmap screen, in order, each a heading and one line. */
export const ROADMAP_SECTIONS = {
  now: { text: 'These work in this build.', title: 'In the app now' },
  next: { text: 'Partly built and switched off. None of it works in this build.', title: 'Next' },
  later: { text: 'Planned and not built. It does not work in this build.', title: 'Later' },
} as const

/** Under the three sections. */
export const ROADMAP_NOTE =
  'Next and Later have no dates. They are listed so nothing is presented as available when it is not.'

/** Profile's row to the Roadmap screen: its second line. */
export const ROADMAP_ROW_DETAIL = 'In the app now, next and later'

export const roadmapItems = (when: RoadmapWhen): RoadmapItem[] => ROADMAP.filter((r) => r.when === when)
