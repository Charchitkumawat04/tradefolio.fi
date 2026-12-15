// T-PD-25: the shared design language in one import. Every screen builds from these:
//
//   import { Card, CardGrid, CardGroup, CircleButton, GlassSurface, PageHeader, SectionHeader, StatCard } from '@/ui/kit'
//
//   <Screen surface="sunk" header={<PageHeader title="…" right={<CircleButton … />} />}>   the neutral page
//     <SectionHeader title="…" text="one line" />                                           heading + one line
//     <CardGrid><StatCard label="…" value="…" sub="…" /> …</CardGrid>                       short figures, two to a row
//     <Card>…</Card>                                                                        anything full width
//     <CardGroup><Row … /><Row … /></CardGroup>                                             rows in one card
//
// Rules: a card is white, radius 24, one soft shadow, no border. Cards stand on `surface="sunk"` (never on white).
// Text on glass is `GLASS_TEXT` (ink). A pressed card or button shrinks to 0.98; reduce motion turns that off.
export {
  Card,
  CARD_GAP,
  CARD_PAD,
  CardGrid,
  CardGroup,
  Figure,
  FIGURE_CARD_MIN_HEIGHT,
  SectionHeader,
  SectionIntro,
  StatCard,
} from '@/ui/card'
export { CAN_BLUR, GLASS_TEXT, glassMode, type GlassMode, GlassSurface, useGlass, useReduceTransparency } from '@/ui/glass'
export {
  PRESS_SCALE,
  pressScale,
  SCREEN_MS,
  stackTransition,
  tabTransition,
  usePressScale,
  useStackTransition,
  useTabTransition,
} from '@/ui/motion'
export {
  AppBar,
  BackButton,
  CIRCLE_BUTTON_DP,
  CircleButton,
  PageHeader,
  ProfileButton,
  Screen,
} from '@/ui/primitives'
