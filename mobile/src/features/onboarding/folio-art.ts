// T-PD-20: Folio as a vector drawing, redrawn from the founder's image (docs/design/mascot/source.png) so that the face
// and body can move. Pure data, no React and no imports: folio.tsx draws these shapes with react-native-svg, and
// folioSvg() below writes the same shapes as an SVG string (used for the evidence pictures and the tests).
//
// One 240 x 240 box. The greens equal the app's tokens (a test checks it): hood = brand, hoodDark = brandPressed,
// hoodLight = up. Shading is flat tones only: no filters, no blur.

export const VIEW = 240

// Eight moods from the first packet, and `oops` from its addendum (shown after a wrong pick; kind, never mocking).
export const FOLIO_MOODS = ['hello', 'curious', 'thinking', 'surprised', 'proud', 'wink', 'calm', 'cheer', 'oops'] as const
export type FolioMood = (typeof FOLIO_MOODS)[number]

export const TONE = {
  cheek: '#BFE6D2',
  cream: '#F4F1E4',
  creamEdge: '#DDD8C2',
  creamShade: '#E9E5D3',
  hood: '#0E5C48',
  hoodDark: '#0D4F3E',
  hoodLight: '#17735A',
  leaf: '#8AD6B2',
  leafDark: '#5DBB93',
  line: '#0D4F3E',
  /** Sparks and confetti: light, because `hello` and `cheer` stand on the deep stage. */
  spark: '#C9EEDB',
  /** The soft green stage beside a question. */
  stage: '#D5ECE0',
  /** The deep stage of the welcome and the end, close to the founder's image: dark at the top, lighter at the bottom. */
  stageDeepBottom: '#86CDAC',
  stageDeepTop: '#0B4134',
  sweat: '#A9DDEA',
  tongue: '#7CCFAA',
  white: '#FFFFFF',
} as const

export type Shape =
  | { t: 'path'; d: string; fill?: string; stroke?: string; sw?: number }
  | { t: 'circle'; cx: number; cy: number; r: number; fill: string }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string }

const line = (d: string, sw: number, stroke: string = TONE.line): Shape => ({ d, stroke, sw, t: 'path' })

/** What part of the 240 box is drawn. `head` is head and shoulders with the badge just in view, for the small size. */
export const BOX = {
  full: { w: VIEW, x: 0, y: 0 },
  head: { w: 168, x: 36, y: 6 },
} as const
export type FolioCrop = keyof typeof BOX

// Points the moving parts turn about, in the 240 box.
export const PIVOT = {
  armL: { x: 93, y: 176 },
  armR: { x: 151, y: 176 },
  badge: { x: 122, y: 168 },
  eyes: { x: 123, y: 96 },
  feet: { x: 120, y: 229 },
  leaf: { x: 122, y: 48 },
  neck: { x: 120, y: 160 },
} as const

export const CAPE: readonly Shape[] = [
  { d: 'M150 150 C164 164 168 190 158 216 L144 204 Z', fill: TONE.hoodDark, t: 'path' },
  { d: 'M100 150 C70 158 40 176 28 204 C30 214 44 218 58 212 C74 206 88 212 100 220 L110 160 Z', fill: TONE.hood, t: 'path' },
  { d: 'M100 152 C74 160 48 176 34 200 C52 186 78 174 106 168 Z', fill: TONE.hoodLight, t: 'path' },
]

export const BODY: readonly Shape[] = [
  {
    d: 'M88 150 C80 170 80 198 88 210 L88 218 Q88 229 100 229 L106 229 Q117 229 117 219 L117 214 L127 214 L127 219 Q127 229 138 229 L144 229 Q156 229 156 218 L156 210 C164 198 164 170 156 150 Z',
    fill: TONE.cream,
    t: 'path',
  },
  { d: 'M89 205 C102 214 142 214 155 205 L156 211 C142 220 102 220 88 211 Z', fill: TONE.creamShade, t: 'path' },
  // The scarf the cape hangs from.
  { d: 'M84 152 Q122 180 160 152 L161 165 Q122 192 83 165 Z', fill: TONE.hood, t: 'path' },
]

export const LEAF: readonly Shape[] = [
  line('M122 50 Q121 40 124 31', 5, TONE.leafDark),
  { d: 'M126 32 C118 10 90 2 68 10 C70 30 98 44 126 32 Z', fill: TONE.leaf, t: 'path' },
  line('M118 30 Q98 26 80 16', 2.5, TONE.leafDark),
]

export const HEAD: readonly Shape[] = [
  { cx: 120, cy: 104, fill: TONE.hood, rx: 72, ry: 58, t: 'ellipse' },
  { cx: 108, cy: 90, fill: TONE.hoodLight, rx: 56, ry: 40, t: 'ellipse' },
  { cx: 123, cy: 111, fill: TONE.hoodDark, rx: 64, ry: 49, t: 'ellipse' },
  { cx: 123, cy: 111, fill: TONE.cream, rx: 60.5, ry: 45.5, t: 'ellipse' },
  { cx: 79, cy: 114, fill: TONE.cheek, rx: 9.5, ry: 6.5, t: 'ellipse' },
  { cx: 167, cy: 114, fill: TONE.cheek, rx: 9.5, ry: 6.5, t: 'ellipse' },
]

/** The round badge with the white rising arrow (the app's own mark). */
export const BADGE: readonly Shape[] = [
  { cx: 122, cy: 168, fill: TONE.hoodLight, r: 17, t: 'circle' },
  { cx: 122, cy: 168, fill: TONE.hoodDark, r: 14.5, t: 'circle' },
  line('M113 173 L119 167 L123 171 L131 163', 2.8, TONE.white),
  line('M125.5 163 L131 163 L131 168.5', 2.8, TONE.white),
]

// ---- Arms -------------------------------------------------------------------------------------------------------

export type ArmArt = 'straight' | 'hip'
export type ArmPose = { art: ArmArt; deg: number }

const ARM_LEN = 30
const arm = (d: string): Shape[] => [line(d, 20.5, TONE.creamEdge), line(d, 19, TONE.cream)]

/** An arm drawn at rest: straight down from the shoulder (turned by its pose), or bent with the hand on the hip. */
export function armShapes(side: 'L' | 'R', art: ArmArt): Shape[] {
  const p = side === 'L' ? PIVOT.armL : PIVOT.armR
  if (art === 'hip') {
    const out = side === 'L' ? -15 : 15
    return arm(`M${p.x} ${p.y} L${p.x + out} ${p.y + 13} L${p.x + out * 0.2} ${p.y + 26}`)
  }
  return arm(`M${p.x} ${p.y} L${p.x} ${p.y + ARM_LEN}`)
}

// ---- Face -------------------------------------------------------------------------------------------------------

export type EyeKind = 'smile' | 'closed' | 'round' | 'wide' | 'up'
export type MouthKind = 'open' | 'openBig' | 'small' | 'flat' | 'o' | 'wide' | 'side' | 'gentle' | 'wobble'
export type BrowKind = 'none' | 'think' | 'raised' | 'worried'

const EYE_Y = 96
const EYE_X = { L: 97, R: 149 } as const

export function eyeShapes(kind: EyeKind, side: 'L' | 'R'): Shape[] {
  const x = EYE_X[side]
  const y = EYE_Y
  switch (kind) {
    case 'smile':
      return [line(`M${x - 9} ${y + 4} Q${x} ${y - 9} ${x + 9} ${y + 4}`, 4.5)]
    case 'closed':
      return [line(`M${x - 8} ${y - 1} Q${x} ${y + 7} ${x + 8} ${y - 1}`, 4)]
    case 'round':
      return [
        { cx: x, cy: y, fill: TONE.line, r: 6.5, t: 'circle' },
        { cx: x + 2, cy: y - 2.5, fill: TONE.white, r: 2, t: 'circle' },
      ]
    case 'wide':
      return [
        { cx: x, cy: y, fill: TONE.line, r: 9, t: 'circle' },
        { cx: x + 3, cy: y - 3.5, fill: TONE.white, r: 2.8, t: 'circle' },
      ]
    case 'up':
      return [
        { cx: x + 4, cy: y - 4, fill: TONE.line, r: 6.5, t: 'circle' },
        { cx: x + 6, cy: y - 6.5, fill: TONE.white, r: 2, t: 'circle' },
      ]
  }
}

export function mouthShapes(kind: MouthKind): Shape[] {
  switch (kind) {
    case 'open':
      return [
        { d: 'M111 109 Q122 113 133 109 Q133 126 122 126 Q111 126 111 109 Z', fill: TONE.line, t: 'path' },
        { cx: 122, cy: 121.5, fill: TONE.tongue, rx: 5.5, ry: 3, t: 'ellipse' },
      ]
    case 'openBig':
      return [
        { d: 'M107 107 Q122 112 137 107 Q137 131 122 131 Q107 131 107 107 Z', fill: TONE.line, t: 'path' },
        { cx: 122, cy: 125, fill: TONE.tongue, rx: 7.5, ry: 4, t: 'ellipse' },
      ]
    case 'small':
      return [line('M115 112 Q122 119 129 112', 3.5)]
    case 'flat':
      return [line('M119 116 L131 115', 3.5)]
    case 'o':
      return [{ cx: 122, cy: 117, fill: TONE.line, rx: 5, ry: 6.5, t: 'ellipse' }]
    case 'wide':
      return [line('M107 109 Q122 125 137 109', 4)]
    case 'side':
      return [line('M114 113 Q125 121 135 108', 3.8)]
    case 'gentle':
      return [line('M113 113 Q122 119.5 131 113', 3.5)]
    case 'wobble':
      // Small and off to one side: unsure, not sad.
      return [line('M117 117 Q121 113 125 116 Q128 118 131 115', 3.5)]
  }
}

export function browShapes(kind: BrowKind): Shape[] {
  switch (kind) {
    case 'none':
      return []
    case 'think':
      return [line('M90 82 L105 81', 3), line('M139 78 Q148 72 157 76', 3)]
    case 'raised':
      return [line('M90 78 Q98 72 106 78', 3), line('M138 78 Q146 72 154 78', 3)]
    case 'worried':
      // Soft, with the inner ends lifted.
      return [line('M88 83 Q97 80 106 77', 3), line('M140 77 Q149 80 158 83', 3)]
  }
}

/** A tiny sweat drop by the temple, for `oops`. */
export const SWEAT: readonly Shape[] = [
  { d: 'M176 66 Q183.5 78 176 83 Q168.5 78 176 66 Z', fill: TONE.sweat, t: 'path' },
  { cx: 174.2, cy: 77.6, fill: TONE.white, r: 1.5, t: 'circle' },
]

/** Three small strokes by the waving hand, as in the founder's image. */
export const SPARKS: readonly Shape[] = [
  line('M186 136 L189 127', 4, TONE.spark),
  line('M194 143 L202 137', 4, TONE.spark),
  line('M197 154 L206 153', 4, TONE.spark),
]

/** Confetti for `cheer`: where each dot starts, its size and colour. They rise 24 units and fade. */
export const CONFETTI = [
  { fill: TONE.leaf, r: 4, x: 50, y: 118 },
  { fill: TONE.spark, r: 3.5, x: 192, y: 112 },
  { fill: TONE.cream, r: 3, x: 176, y: 62 },
] as const
export const CONFETTI_RISE = 24

// ---- The eight moods ----------------------------------------------------------------------------------------------

export type MoodSpec = {
  eyes: readonly [EyeKind, EyeKind]
  mouth: MouthKind
  brows: BrowKind
  armL: ArmPose
  armR: ArmPose
  /** Head tilt in degrees, clockwise. */
  tilt: number
  /** True when at least one eye is open, so Folio blinks. */
  blinks: boolean
}

// Arm angles are clockwise from "straight down": +50 hangs out to the left, -50 to the right, about 150 points up.
const DOWN_L: ArmPose = { art: 'straight', deg: 48 }
const DOWN_R: ArmPose = { art: 'straight', deg: -48 }

export const MOODS: Record<FolioMood, MoodSpec> = {
  calm: { armL: DOWN_L, armR: DOWN_R, blinks: false, brows: 'none', eyes: ['closed', 'closed'], mouth: 'gentle', tilt: 0 },
  cheer: {
    armL: { art: 'straight', deg: 148 },
    armR: { art: 'straight', deg: -148 },
    blinks: false,
    brows: 'none',
    eyes: ['smile', 'smile'],
    mouth: 'openBig',
    tilt: 0,
  },
  curious: { armL: DOWN_L, armR: DOWN_R, blinks: true, brows: 'none', eyes: ['round', 'round'], mouth: 'small', tilt: 6 },
  hello: {
    armL: DOWN_L,
    armR: { art: 'straight', deg: -132 },
    blinks: false,
    brows: 'none',
    eyes: ['smile', 'smile'],
    mouth: 'open',
    tilt: 0,
  },
  oops: { armL: DOWN_L, armR: DOWN_R, blinks: true, brows: 'worried', eyes: ['round', 'round'], mouth: 'wobble', tilt: -6 },
  proud: {
    armL: { art: 'hip', deg: 0 },
    armR: { art: 'hip', deg: 0 },
    blinks: false,
    brows: 'none',
    eyes: ['smile', 'smile'],
    mouth: 'wide',
    tilt: 0,
  },
  surprised: { armL: DOWN_L, armR: DOWN_R, blinks: true, brows: 'raised', eyes: ['wide', 'wide'], mouth: 'o', tilt: 0 },
  thinking: {
    armL: DOWN_L,
    armR: { art: 'straight', deg: 152 },
    blinks: true,
    brows: 'think',
    eyes: ['up', 'up'],
    mouth: 'flat',
    tilt: 0,
  },
  wink: { armL: DOWN_L, armR: DOWN_R, blinks: true, brows: 'none', eyes: ['round', 'smile'], mouth: 'side', tilt: 0 },
}

/** The waving arm swings this many degrees each way in `hello`. */
export const WAVE_DEG = 12

// ---- The same drawing as an SVG string ----------------------------------------------------------------------------

function shapeSvg(s: Shape): string {
  if (s.t === 'circle') return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${s.fill}"/>`
  if (s.t === 'ellipse') return `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" fill="${s.fill}"/>`
  const stroke = s.stroke
    ? ` stroke="${s.stroke}" stroke-width="${s.sw ?? 1}" stroke-linecap="round" stroke-linejoin="round"`
    : ''
  return `<path d="${s.d}" fill="${s.fill ?? 'none'}"${stroke}/>`
}

const group = (shapes: readonly Shape[], turn?: { deg: number; x: number; y: number }): string =>
  `<g${turn && turn.deg ? ` transform="rotate(${turn.deg} ${turn.x} ${turn.y})"` : ''}>${shapes.map(shapeSvg).join('')}</g>`

/** The eyes, brows and mouth of one mood. */
export function faceShapes(mood: FolioMood): { eyes: Shape[]; rest: Shape[] } {
  const m = MOODS[mood]
  return {
    eyes: [...eyeShapes(m.eyes[0], 'L'), ...eyeShapes(m.eyes[1], 'R')],
    rest: [
      ...browShapes(m.brows),
      ...mouthShapes(m.mouth),
      ...(mood === 'hello' ? SPARKS : []),
      ...(mood === 'oops' ? SWEAT : []),
    ],
  }
}

/** The deep stage as an SVG document: the same two colours and halo that folio.tsx draws. */
export function deepStageSvg(size: number): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${VIEW} ${VIEW}">`,
    `<defs><linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TONE.stageDeepTop}"/><stop offset="1" stop-color="${TONE.stageDeepBottom}"/></linearGradient>`,
    `<radialGradient id="halo" cx="0.5" cy="0.46" r="0.5"><stop offset="0" stop-color="${TONE.white}" stop-opacity="${HALO_OPACITY}"/><stop offset="1" stop-color="${TONE.white}" stop-opacity="0"/></radialGradient></defs>`,
    `<rect width="${VIEW}" height="${VIEW}" fill="url(#deep)"/><rect width="${VIEW}" height="${VIEW}" fill="url(#halo)"/>`,
    '</svg>',
  ].join('')
}
/** How strong the light patch behind Folio is on the deep stage, so the hood stays readable on the dark top. */
export const HALO_OPACITY = 0.34

/** Folio in one mood, still, as a complete SVG document. The layers and their order are those of folio.tsx. */
export function folioSvg(mood: FolioMood, size: number = VIEW, crop: FolioCrop = 'full'): string {
  const box = BOX[crop]
  const m = MOODS[mood]
  const face = faceShapes(mood)
  const head = `<g${m.tilt ? ` transform="rotate(${m.tilt} ${PIVOT.neck.x} ${PIVOT.neck.y})"` : ''}>${group(LEAF)}${group(HEAD)}${group(face.eyes)}${group(face.rest)}</g>`
  const confetti =
    mood === 'cheer'
      ? CONFETTI.map((c) => `<circle cx="${c.x}" cy="${c.y - CONFETTI_RISE / 2}" r="${c.r}" fill="${c.fill}"/>`).join('')
      : ''
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box.x} ${box.y} ${box.w} ${box.w}">`,
    group(CAPE),
    group(BODY),
    head,
    group(BADGE),
    group(armShapes('L', m.armL.art), { deg: m.armL.deg, ...PIVOT.armL }),
    group(armShapes('R', m.armR.art), { deg: m.armR.deg, ...PIVOT.armR }),
    confetti,
    '</svg>',
  ].join('')
}
