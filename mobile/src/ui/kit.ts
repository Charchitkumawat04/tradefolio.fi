// T-PD-25: the shared design language in one import. Every screen builds from these:
//
//   import { Card, CardGroup, CardSection, CircleButton, Hero, QuickActions, Screen, StatCard } from '@/ui/kit'
//
//   <Screen floating={<AppBar title="…" />}>            a tab root: the title row floats, glass once content is under it
//     <Hero label="…" value="…" sub="…" />              one large centred figure with a small label above it
//     <QuickActions actions={[…]} />                    round buttons with a short label under each
//     <CardSection title="…" text="one line">           heading + one line, then its cards
//       <Card>…</Card>                                  anything full width
//       <CardGroup><Row … /><Row … /></CardGroup>       rows in one card
//     </CardSection>
//     <CardGrid><StatCard label="…" value="…" sub="…" /> …</CardGrid>   short figures, two to a row
//     <PinnedFooter><Button … /></PinnedFooter>          the one action, on a glass footer
//   </Screen>
//
// Rules: the page is a soft vertical gradient (never flat grey, never white). A card is white, radius 28, one soft
// shadow, no border; a card inside a card draws no second surface (`InCard`). `Section` on the page is a card too.
// Text on glass is `GLASS_TEXT` (ink), never `muted`. A pressed card or button shrinks to 0.98; reduce motion turns
// that off. With "reduce transparency" on, glass is a solid white fill.
export {
  Card,
  CARD_GAP,
  CARD_PAD,
  CARD_SURFACE,
  CardGrid,
  CardGroup,
  CardSection,
  Figure,
  FIGURE_CARD_MIN_HEIGHT,
  Hero,
  HERO_SIZE,
  InCard,
  SectionHeader,
  SectionIntro,
  StatCard,
} from '@/ui/card'
export {
  CAN_BLUR,
  GLASS_TEXT,
  glassMode,
  type GlassMode,
  GlassSurface,
  GlassTarget,
  useGlass,
  useReduceTransparency,
} from '@/ui/glass'
export { PageWash } from '@/ui/gradient'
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
  FooterGlass,
  PageHeader,
  PinnedFooter,
  ProfileButton,
  QUICK_ACTION_DP,
  type QuickAction,
  QuickActions,
  Screen,
} from '@/ui/primitives'
export { reportScroll, resetScroll, trackScroll, useScrolledDown } from '@/ui/scroll-state'
