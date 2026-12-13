// tradefolio.fi app tokens, direction "Checked". Source: DESIGN.md §2 (colour), §3.1 (families), §4 (spacing, shape,
// elevation) and §10 (motion). Names match the website's `--tf-*` custom properties. The old green system is retired
// (DESIGN.md §2.3, map in §13.1).
//
// Two voices: the rule's claim is ink in the serif; tradefolio.fi's check is pencil blue in the sans, with a mark in
// the margin. Everything else is neutral ink and grey on white. Green and red belong to the chart only.

export const color = {
  /** Page and screen background. */
  paper: '#FFFFFF',
  /** Pressed row, skeleton block, input fill, the box around a hash or address. */
  paperSunk: '#F4F6F8',
  /** Main text, the rule's voice, the selected chip, the active navigation item. 17.8 : 1 on paper. */
  ink: '#15181C',
  /** Running text of more than one line. 12.8 : 1. */
  ink2: '#2D333A',
  /** Secondary text: meta lines, notices, inactive navigation. 6.4 : 1 (5.9 on paperSunk). The lightest text allowed. */
  muted: '#57606A',
  /** The hairline between rows. Decoration only: nothing may depend on seeing it. */
  line: '#E1E5EA',
  /** Outline of a control (unselected chip, input, secondary button); chart axis. 3.3 : 1. */
  lineStrong: '#858F9B',
  /** Our voice: verdict, note, margin mark; the one primary button; focus. 7.9 : 1. */
  pencil: '#1D3FD0',
  /** Primary button when pressed. */
  pencilPressed: '#1733AD',
  /** Background of a note that must stand apart (the challenge reveal). Rare. */
  pencilTint: '#EDF0FD',
  /** Text and icon on a pencil button. */
  onPencil: '#FFFFFF',
  /** Price rose: chart and change figure, always with a sign or word. 5.3 : 1. */
  up: '#0B7A58',
  /** Price fell: chart and change figure, always with a sign or word. Also errors. 5.7 : 1. */
  down: '#B93A22',
  /** No change; the timeout share. 4.7 : 1. */
  flat: '#6B7480',
  /** Text and icon of a warning (stale data, offline). 6.8 : 1. */
  warn: '#8A4B00',
  /** Background of a warning banner. */
  warnTint: '#FFF3E4',
  /** Background of an error banner; text on it uses `down`. */
  dangerTint: '#FDECE8',
} as const

export type ColorName = keyof typeof color

/** DESIGN.md §4.3. Rows, sections and screens have no radius: they are not boxes. Nothing is pill-shaped. */
export const radius = {
  /** Chips, inputs, small buttons, the box around a hash. */
  sm: 8,
  /** Buttons 48 and taller; banners. */
  md: 10,
  /** Top corners of a bottom sheet; a dialog; a framed chart. */
  lg: 16,
  /** Round things only: coin logos, an avatar, a radio dot. */
  full: 9999,
} as const

/** DESIGN.md §4.1: one scale on a 4-point grid, named by step. */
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
  /** The margin column that holds our mark; our note starts at its right edge. Nothing else uses this indent. */
  margin: 36,
} as const

/** DESIGN.md §10. With reduced motion on, every duration is 0. */
export const motion = {
  /** Colour change on press and selection. Ease-out. */
  pressMs: 120,
  /** A disclosure opening; a chevron turning. cubic-bezier(0.2, 0, 0, 1). */
  expandMs: 200,
  /** The margin mark drawn at a challenge reveal. Ease-out. */
  markMs: 240,
} as const

/** Font family names as registered with expo-font in src/theme/fonts.ts (DESIGN.md §3.1). */
export const font = {
  /** Literata 500: the rule's statement, the user's answer, the brand's own headline. */
  serif: 'Literata-Medium',
  /** Literata 400 italic: "The rule says go long." */
  serifItalic: 'Literata-Italic',
  sans: 'LibreFranklin-Regular',
  sansMedium: 'LibreFranklin-Medium',
  sansSemibold: 'LibreFranklin-SemiBold',
  sansBold: 'LibreFranklin-Bold',
  /** Strings compared character by character (a hash, a wallet address). No monospace font is bundled. */
  mono: 'monospace',
} as const
