// tradefolio.fi app tokens: the simple screens in the green look (SIMPLE_CHANGES.md §1, T-DT-12 part B). Values come
// from the green system on main (`mobile/src/theme/tokens.ts`, `web/src/main.css`); §1.1 names the source of each.
// Every colour, radius, spacing, motion and font name lives here; nothing else in `src` writes a hex value or a face.
//
// How colour is used: `brand` means "you can tap this" (the one Primary button, text links, the active tab, a switch
// that is on, the focus ring) and titles the panel after a challenge answer. A grade is `ink`. `up` and `down` always
// come with a sign, a word or an arrow, and never colour a button.

export const color = {
  /** Page and screen background. */
  paper: '#FFFFFF',
  /**
   * Pressed row, skeleton, secondary button and chip fill, segmented track, the box around a hash. Also the light
   * neutral page that Discover's white cards stand on (T-PD-23).
   */
  paperSunk: '#EDF0EF',
  /** Main text. 15.4 : 1 on paper. */
  ink: '#0B2A22',
  /** The green look has one ink; kept as a name so call sites do not change. */
  ink2: '#0B2A22',
  /** Small secondary text on `brandTint` or `paperSunk`. 5.8 : 1 on paper, 5.0 on paperSunk and brandTint. */
  inkSoft: 'rgba(11,42,34,0.70)',
  /** Secondary text: meta lines, notices, inactive navigation. 5.2 : 1 (4.6 on paperSunk and on the wash). */
  muted: '#5F706A',
  /** The hairline between rows. Decoration only: nothing may depend on seeing it. */
  line: 'rgba(11,42,34,0.08)',
  /** Outline of the choice button; chevrons; chart axis. 3.4 : 1. */
  lineStrong: '#7F8E88',
  /** "You can tap this": the one Primary button, text links, the active tab, a switch that is on, focus. 8.0 : 1. */
  brand: '#0E5C48',
  /** Primary button when pressed. */
  brandPressed: '#0D4F3E',
  /** The panel after a challenge answer. `brand` on it 6.8 : 1. */
  brandTint: '#E2F1EA',
  /** Text and icon on a brand button. 8.0 : 1 on brand. */
  onBrand: '#FFFFFF',
  /** Price rose: text and icons only, always with a sign or word. 5.8 : 1. */
  up: '#17735A',
  /** Price fell: text and icons only, always with a sign or word. Also errors. 6.7 : 1. */
  down: '#A8321F',
  /** No change; the timeout share. 5.2 : 1. */
  flat: '#5F706A',
  /** Up candles and chart lines only, never text. 4.0 : 1. */
  chartUp: '#1B8F6D',
  /** Down candles and chart lines only, never text. 3.5 : 1. */
  chartDown: '#E0604C',
  /** Text and icon of a warning (stale data, offline). 6.8 : 1. */
  warn: '#8A4B00',
  /** Background of a warning banner. */
  warnTint: '#FFF3E4',
  /** Background of an error banner; text on it uses `down` (5.9 : 1). */
  dangerTint: '#FFEDEA',
} as const

export type ColorName = keyof typeof color

/** The one gradient in the app (SIMPLE_CHANGES.md §1.2): the mint wash at the top of every screen. */
export const gradient = {
  wash: {
    stops: [
      { color: '#EAF3EE', offset: 0 },
      { color: '#F5FAF7', offset: 0.45 },
      { color: '#FFFFFF', offset: 1 },
    ],
    /** dp, under the status bar, full width, behind the content. */
    height: 200,
  },
  /**
   * The page every card stands on (T-PD-25): a soft vertical gradient, mint at the top, a warm neutral at the bottom,
   * drawn once behind the scrolling content. Every stop keeps `muted` text at 4.5 : 1 or more.
   */
  page: {
    stops: [
      { color: '#E8F3EE', offset: 0 },
      { color: '#EEF2F0', offset: 0.42 },
      { color: '#F3F4F2', offset: 1 },
    ],
  },
} as const

/** SIMPLE_CHANGES.md §1.5. Rows, sections and screens have no radius: they are not boxes. */
export const radius = {
  /** Inputs; the box around a hash or an address. */
  sm: 12,
  /** Banners. */
  md: 16,
  /** A card (T-PD-25), on every screen. A0's addition asked for a large radius, about 28 to 32. */
  card: 28,
  /** The panel after a challenge answer; a dialog. */
  lg: 26,
  /** The top corners of a bottom sheet. */
  sheet: 32,
  /** Buttons, chips and the segmented control are pills; also coin logos. */
  full: 9999,
} as const

/** One scale on a 4-point grid, named by step. */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  24: 96,
  /** Screen gutter on a phone (space.5). */
  gutter: 20,
} as const

/** With reduced motion on, every duration is 0. */
export const motion = {
  /** Colour change on press and selection. Ease-out. */
  pressMs: 120,
  /** A disclosure opening; a chevron turning. */
  expandMs: 200,
  /** The active tab's pill growing and its label fading in (T-PD-23). Ease-out; skipped under reduced motion. */
  tabMs: 220,
  /** A screen change (T-PD-25). Ease-out; none under reduced motion. */
  screenMs: 220,
  /** A pressed card or button (T-PD-25). 1 under reduced motion. */
  pressScale: 0.98,
} as const

/**
 * The one soft shadow of a card (T-PD-23, Discover). Cards have no border, so on the `paperSunk` page the shadow and
 * the white fill are what set a card apart. The tab bar keeps its own, stronger shadow in `glass`.
 */
export const shadow = {
  card: '0px 6px 20px rgba(11,42,34,0.06), 0px 1px 3px rgba(11,42,34,0.05)',
  /** The active tab's pill, raised inside the glass bar (T-PD-25): a short shadow under it and a lit top edge. */
  raised: '0px 2px 6px rgba(11,42,34,0.28), inset 0px 1px 0px rgba(255,255,255,0.28)',
} as const

/**
 * The floating tab bar's glass (T-PD-11). Over a blur, the veil keeps labels readable on busy charts; without blur
 * (reduce transparency, high-contrast text, Android below 12) the bar is solid `paper`.
 */
export const glass = {
  veil: 'rgba(255,255,255,0.72)',
  /** The fill where there is nothing to blur (T-PD-25): translucent white, with the hairline and the rim. */
  fill: 'rgba(255,255,255,0.86)',
  /** Light top edge, the "lit" rim of the glass. */
  rim: 'rgba(255,255,255,0.9)',
  /** Hairline that still shows over white content. */
  edge: 'rgba(11,42,34,0.10)',
  shadow: '0px 10px 28px rgba(11,42,34,0.16), 0px 2px 6px rgba(11,42,34,0.08)',
  blur: 36,
} as const

/**
 * Font family names as registered with expo-font in src/theme/fonts.ts (SIMPLE_CHANGES.md §1.3). Two families, five
 * files, all SIL OFL 1.1. Instrument Sans stands in for General Sans, whose licence does not allow bundling (§7).
 */
export const font = {
  /** Instrument Sans 600: titles, claims, figures; the selected tab label. */
  display: 'InstrumentSans-SemiBold',
  /** Instrument Sans 500: unselected tab labels (T-PD-11). */
  displayMedium: 'InstrumentSans-Medium',
  /** Inter 400: body, notes, meta, notices. */
  sans: 'Inter-Regular',
  /** Inter 500: labels, unselected controls. */
  sansMedium: 'Inter-Medium',
  /** Inter 600: the grade line, row titles, buttons. */
  sansSemibold: 'Inter-SemiBold',
  /** Strings compared character by character (a hash, a wallet address). No monospace font is bundled. */
  mono: 'monospace',
} as const
