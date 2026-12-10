// tradefolio.fi mobile tokens. Source: design/tokens.json (measured on the reference in Brave) and
// web/src/main.css (the approved landing page). Values marked "app" are mobile-specific choices.
// The mapping is documented in docs/UX_SPEC.md §1.

export const color = {
  ink: '#0B2A22',
  inkMuted: '#5F706A',
  inkSoft: 'rgba(11,42,34,0.70)',
  brand: '#0E5C48',
  brand600: '#17735A',
  brand700: '#0D4F3E',
  brand400: '#4FA889',
  brand300: '#8CC9B3',
  mint100: '#E2F1EA',
  grey100: '#E4EAE8',
  grey50: '#EDF0EF',
  night: '#06080C',
  white: '#FFFFFF',
  amber: '#FFB86B',
  amberInk: '#8A4B00',
  amberTint: '#FFF3E4',
  coral: '#FF7A66',
  coralInk: '#A8321F',
  coralTint: '#FFEDEA',
  live: '#1B8F6D',
  liveRing: 'rgba(75,240,192,0.18)',
  onDark: 'rgba(255,255,255,0.84)',
  onDarkSoft: 'rgba(255,255,255,0.74)',
  // app: hairlines and tints derived from ink/brand alpha, as on the landing cards
  hairline: 'rgba(11,42,34,0.08)',
  hairlineStrong: 'rgba(11,42,34,0.14)',
  tint: 'rgba(14,92,72,0.04)',
  page: '#F5FAF7',
  // chart semantics (always paired with text/icon)
  up: '#1B8F6D',
  down: '#E0604C',
  flat: '#8A9893',
} as const

// Multi-stop gradients from the landing (angle → x1,y1,x2,y2 handled by <Gradient>).
export const gradient = {
  hero: { angle: 180, stops: [['#0A3A2F', 0], ['#11523F', 0.34], ['#3E8A70', 0.62], ['#CFE5DC', 0.84], ['#FFFFFF', 1]] },
  panel: { angle: 180, stops: [['#F5FAF7', 0], ['#EAF3EE', 1]] },
  cta: { angle: 160, stops: [['#13604B', 0], ['#0B4134', 0.55], ['#072B23', 1]] },
  tile: { angle: 135, stops: [['#2A8F72', 0], ['#0D4A3A', 1]] },
  button: { angle: 180, stops: [['#17735A', 0], ['#0D4F3E', 1]] },
  buttonDark: { angle: 180, stops: [['#1A2E28', 0], ['#0B1A16', 1]] },
  // app: the landing hero gradient stopped before it turns white, so white CTAs keep contrast full-screen
  welcome: { angle: 180, stops: [['#0A3A2F', 0], ['#11523F', 0.38], ['#2F7A62', 0.78], ['#3E8A70', 1]] },
  page: { angle: 180, stops: [['#EAF3EE', 0], ['#F5FAF7', 0.45], ['#FFFFFF', 1]] },
} as const

export type GradientName = keyof typeof gradient

export const radius = {
  pill: 100,
  nav: 22,
  card: 26,
  cardSmall: 16,
  tile: 12,
  chip: 6,
  sheet: 32, // app
} as const

export const space = { gutter: 20, cardPad: 18, section: 28 } as const // app

// Font family names as registered with expo-font in src/theme/fonts.ts.
export const font = {
  display: 'GeneralSans-Semibold',
  displayMedium: 'GeneralSans-Medium',
  serif: 'InstrumentSerif-Italic',
  body: 'Inter-Regular',
  bodyMedium: 'Inter-Medium',
  bodySemibold: 'Inter-SemiBold',
  mono: 'GeistMono-Medium',
} as const

// Shadows. Android renders `elevation` only; iOS uses the shadow* values (measured web shadows approximated).
export const shadow = {
  card: {
    elevation: 2,
    shadowColor: '#06080C',
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
  },
  float: {
    elevation: 8,
    shadowColor: '#06080C',
    shadowOffset: { height: 18, width: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 28,
  },
  button: {
    elevation: 3,
    shadowColor: '#0D4F3E',
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
  },
} as const

export const motion = {
  // Landing: cubic-bezier(0.22,1,0.36,1) 0.8s ≈ Framer spring bounce 0.12. App reveals are shorter.
  revealMs: 420,
  staggerMs: 60,
} as const
