// Features that are in the code but do not work in this build (T-A5-12 item 24). Profile does not link them; one
// Roadmap row lists them as "Not in this build". The routes and screens are kept, nothing is deleted. No third-party
// exchange or wallet names (ADR 0003 §6).

export const PROFILE_FEATURES = {
  connectApps: false,
  futuresRow: false,
  notifications: false,
} as const

export const NOT_IN_BUILD = 'Not in this build'

export interface RoadmapItem {
  id: 'alerts' | 'futures' | 'apps' | 'swap'
  title: string
  detail: string
  status: typeof NOT_IN_BUILD
}

export const ROADMAP: readonly RoadmapItem[] = [
  {
    detail: 'An opt-in notice when a rule triggers. Nothing is scheduled or sent yet.',
    id: 'alerts',
    status: NOT_IN_BUILD,
    title: 'Signal alerts',
  },
  {
    detail: 'Open perpetual positions in your wallet, read-only. The screen exists but is not connected to real data.',
    id: 'futures',
    status: NOT_IN_BUILD,
    title: 'Futures view',
  },
  {
    detail: 'A read-only import of your positions from other apps, to compare them with signals.',
    id: 'apps',
    status: NOT_IN_BUILD,
    title: 'Connect your trading apps',
  },
  {
    detail: 'Spot swaps from your own wallet, signed by you. It is in security review and switched off.',
    id: 'swap',
    status: NOT_IN_BUILD,
    title: 'In-app swap',
  },
]
