# Component, icon, colour, type and spacing inventory

Task T-DT-01 · DL · 2026-12-13 (UTC) · website source `web/` at `f73ff0a`, app source `mobile/` (v0.1.3 release line) at the same commit.

This is a count of what exists today. It does not choose a direction (that is T-DT-03). Finding IDs such as `A-12` or `W-05` point to `docs/design/UX_AUDIT.md`.

**How the numbers were produced.** Two read-only Python scripts walked the source and counted literals with regular expressions: every `.ts`/`.tsx` under `mobile/src` except tests, and `web/src/main.css` with `web/index.html`. Regex counts can miss a value written in an unusual form, so treat each count as "at least". Rendered sizes on the website were measured in Chromium through Playwright at device pixel ratio 1. Nothing in the app column was measured on a device; app values are read from source and from the 20 screenshots.

---

## 1. The two surfaces at a glance

| | Website (`web/`) | App (`mobile/`) |
|---|---|---|
| Size | `index.html` 419 lines, `src/main.css` 831 lines, `src/main.js` 87 lines | 173 source files, 13,509 non-comment lines (generated files excluded) |
| Token file | `:root` block, `web/src/main.css:10-56`, 39 custom properties | `mobile/src/theme/tokens.ts`, 106 lines |
| Styling system | One hand-written stylesheet | **Two systems.** tradefolio primitives with inline styles (`src/ui/`), and the Solana starter template's HeroUI Native + Uniwind/Tailwind `className` components (`src/features/wallet`, `shell`, `settings`, `tools`, `cluster`, `core`) |
| Icon source | 31 inline SVG symbols, `web/index.html` sprite | Lucide 59 icons vendored (`src/ui/icons.generated.ts`), plus Ionicons from `@expo/vector-icons` in 10 template files |
| Dark theme | None (`color-scheme` is never set) | None for tradefolio screens (`app.json` `userInterfaceStyle: light`); the template files carry `dark:` classes that never apply |
| Shared palette | The colour values in `tokens.ts` lines 6-28 repeat `main.css` lines 11-28 by hand. There is no shared source file, so the two can drift. |

---

## 2. App (`mobile/`)

### 2.1 Tokens defined (`mobile/src/theme/tokens.ts`)

| Class | Count | Values |
|---|---|---|
| Colour (`color`, lines 5-38) | 30 | ink, inkMuted, inkSoft, brand, brand600, brand700, brand400, brand300, mint100, grey100, grey50, night, white, amber, amberInk, amberTint, coral, coralInk, coralTint, live, liveRing, onDark, onDarkSoft, hairline, hairlineStrong, tint, page, up, down, flat |
| Gradient (`gradient`, lines 41-51) | 8 | hero, panel, cta, tile, button, buttonDark, welcome, page. In use: cta ×3, page ×2, tile ×2, button, buttonDark, welcome. `hero` and `panel` are not referenced by a literal name in any file. |
| Radius (`radius`, lines 55-63) | 7 | pill 100, nav 22, card 26, cardSmall 16, tile 12, chip 6, sheet 32 |
| Spacing (`space`, line 65) | 3 | gutter 20, cardPad 18, section 28 |
| Font family (`font`, lines 68-75) | 6 | General Sans Semibold and Medium, Inter Regular / Medium / SemiBold, Geist Mono Medium |
| Shadow (`shadow`, lines 78-100) | 3 | card, float, button (legacy `elevation` + `shadow*` props) |
| Motion (`motion`, lines 102-106) | 2 | revealMs 420, staggerMs 60 |

There is no token for font size (the type scale lives in `src/ui/text.tsx`), for icon size, for touch-target height, or for a spacing scale.

### 2.2 Type scale (`mobile/src/ui/text.tsx:21-39`)

13 roles, 10 distinct sizes.

| Role | Face | Size / line | Uses of `variant="…"` |
|---|---|---|---|
| display | General Sans 600 | 34 / 38 | 6 |
| price | General Sans 600 | 36 / 40 | 5 |
| title | General Sans 600 | 26 / 30 | 6 |
| priceSmall | General Sans 600 | 22 / 26 | 1 |
| cardTitle | General Sans 600 | 19 / 23 | 19 |
| lead | Inter 400 | 16 / 24 | 2 |
| body | Inter 400 | 15 / 22 | 12 |
| bodyStrong | Inter 500 | 15 / 22 | 32 |
| button | Inter 500 | 15 / 20 | 1 |
| small | Inter 500 | 13 / 18 | 96 |
| mono | Geist Mono 500 | 12.5 / 16 | 13 |
| micro | Inter 500 | 11.5 / 15 | 48 |
| eyebrow | Inter 500 | 11.5 / 15 | 8 |

Observations, all from source:

- `small` (13) and `micro` (11.5) carry 144 of the 249 explicit `variant` uses counted above. Body text at 15 or more is the minority. This is the source of the "everything is small print" reading in the screenshots (A-08).
- `micro` and `eyebrow` are the same size, line height and face; only the default colour differs. One role is redundant.
- Font scaling is capped: `maxFontSizeMultiplier` 1.8 by default and 1.4 for display and price (`text.tsx:43`), 1.3 on `Tag` (`primitives.tsx:284`), 1.2 on chart labels. `allowFontScaling={false}` is not used anywhere. Large-text behaviour was not rendered (see the audit's "not inspected" list).

**Font-size overrides outside the scale: 31** (46 `fontSize:` literals in total, 13 are the scale, 2 are in generated chart code). They produce 20 distinct sizes on screen, from 9.5 to 48.

| Size | Where |
|---|---|
| 9.5 | `Tag` label, `src/ui/primitives.tsx:284` |
| 10 | six chart labels, `src/features/charts/candle-chart.tsx:172,190,197,212,228,290`; canvas labels `chart-html.ts:130` |
| 10.5 | `onboarding-screen.tsx:175`, `play/challenge-card.tsx:100`, `paper/paper-screen.tsx:215,314` |
| 11 | `signals/signal-card.tsx:165`, `discover/discover-screen.tsx:46`, `candle-chart.tsx:293,296` |
| 12, 13, 14 | `signals/signal-card.tsx:59`, `discover/market-card.tsx:37`, `discover-screen.tsx:49` |
| 15, 20 | `Wordmark`, `onboarding-screen.tsx:141,145,149` |
| 21 | `play/challenge-card.tsx:105` |
| 22 | `SectionHead`, `primitives.tsx:491` (overrides `title` 26 every time it is used) |
| 44 | welcome headline, `onboarding-screen.tsx:68` |
| 11.5, 19 | tab label `app/(tabs)/_layout.tsx:21`, stack header `app/(tabs)/profile/_layout.tsx:10` |

### 2.3 Colour literals outside the token file

| | Total | Distinct | Notes |
|---|---|---|---|
| Hex | 92 | 44 | 38 are inside the vendored chart library (`features/charts/tv/chart-assets.generated.ts`) and 8 inside generated coin SVGs. **46 are hand-written.** |
| `rgb()/rgba()` | 45 | 37 | 14 generated. `src/ui/primitives.tsx` alone has 12. |

Hand-written offenders, by file:

| File | Literals | What |
|---|---|---|
| `src/features/shell/data-access/use-theme.ts` | 9 hex | The starter template's light/dark theme (`#FAFAFA`, `#A3A3A3`, `#737373`, `#208AEF` …). A second, unrelated palette. |
| `src/features/onboarding/onboarding-screen.tsx` | 7 hex, 2 rgba | `'#fff'` passed as `tone` seven times; glass card `rgba(255,255,255,0.10)` / `0.18` (lines 164-165) |
| `src/ui/primitives.tsx` | 6 hex, 12 rgba | `'#fff'` ×4, `'#0B1A16'` (line 201), dashed amber `rgba(196,113,18,0.45)` (46), ripple `rgba(14,92,72,0.06)` ×3, tag borders (267-270), eyebrow fills (314-315), status-bar scrim `rgba(255,255,255,0.94)` (459) |
| `src/ui/coin.tsx` | 6 hex | Hand-drawn asset marks: `#F7931A`, `#1F2A37`, `#14F195`, `#9945FF`, `#0E1116` (see 2.6) |
| `src/features/charts/rule-lines.ts`, `sparkline.tsx`, `candle-chart.tsx`, `tv/chart-html.ts` | 8 hex, 12 rgba | Chart line and fill colours kept apart from `color.up` / `color.down` |
| `src/features/paper/paper-screen.tsx`, `profile/profile-screen.tsx` | 5 hex | `'#fff'` as `tone` |
| `src/app/(tabs)/discover/_layout.tsx`, `play/_layout.tsx` | 2 hex | header colours |

`'#fff'` or `'#FFFFFF'` is written 30 times although `color.white` exists.

### 2.4 Spacing, radius, icon size and shadow

| | Count | Detail |
|---|---|---|
| `padding*` / `margin*` / `gap` literals | 249 | 20 distinct values: −22, −20, 0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 28, 30, 32 |
| Uses of a `space.*` token | 5 | — |
| Most used values | | 12 (×40), 8 (×39), 10 (×39), 6 (×37), 4 (×22), 14 (×22) |
| Off a 4-point grid | | 6, 10 and 14 account for 98 of the 249 literals |
| `borderRadius` literals outside tokens | 12 | values 2, 3, 6, 9, 12, 100. `100` is written six times although `radius.pill` exists (for example `discover/market-screen.tsx:51`). `IconTile` computes `size * 0.3` (`primitives.tsx:139`). |
| Icon sizes passed to `<Icon>` | 12 distinct | 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 28 |
| Shadow | 3 tokens, 1 literal outside | Shadows are legacy `elevation` / `shadowColor` props. On Android only `elevation` draws, so `card` is elevation 2 and `button` elevation 3. |

Files with the most spacing literals: `src/ui/primitives.tsx` 33, `features/swap/swap-screen.tsx` 29, `features/signals/signal-screen.tsx` 26, `features/discover/market-screen.tsx` 16, `features/profile/profile-screen.tsx` 16.

Measured against the Expo design-system audit rubric (escapes per 100 source lines): spacing 1.8 (drifting, close to systemic), colour 0.6 counting hand-written literals only (drifting), type 0.2, radius 0.1. The spacing scale is the missing token class.

### 2.5 tradefolio primitives (`mobile/src/ui/`)

| Component | File:line | Uses / files | Variants | Min touch height | Notes |
|---|---|---|---|---|---|
| `T` | `text.tsx:41` | 268 / 29 | 13 roles | — | Tabular numerals on by default |
| `Icon` | `primitives.tsx:18` | 38 / 16 | size, tone | — | Stroke 1.6, or 2.0 at 13 px and below. Hidden from screen readers. |
| `Card` | `primitives.tsx:30` | 46 / 22 | white, tint, mint; dashed | — | Radius 26, 1 px border **and** elevation on every white card (A-07) |
| `PressableCard` | `primitives.tsx:62` | 2 / 2 | — | content | Ripple + opacity |
| `Disclosure` | `primitives.tsx:93` | 4 / 1 | flat | 48 | A whole `Card` per row unless `flat` (A-13) |
| `IconTile` | `primitives.tsx:134` | 1 / 1 | label or icon | — | Gradient tile. Only reached as the fallback of `AssetMark`. |
| `Button` | `primitives.tsx:162` | 53 / 19 | primary ×6, light ×26, ghost ×4, dark ×1 | 50 | `primary` and `dark` are gradients with a tinted shadow. No size prop. No destructive variant. |
| `Chip` | `primitives.tsx:229` | 18 / 8 | selected; static when `onPress` is missing | 36 + 6 slop = 48 | The same pill is both a filter button and a non-interactive label (A-10) |
| `Tag` | `primitives.tsx:265` | 16 / 8 | amber ×1, grey ×9, mint ×1, coral ×0 | — | 9.5 px text |
| `LiveDot` | `primitives.tsx:291` | 4 / 4 | stale | — | |
| `Eyebrow` | `primitives.tsx:308` | 3 / 2 | dot, onDark | — | A bordered pill that is not interactive |
| `Segmented` | `primitives.tsx:332` | 4 / 4 | — | **40**, no hit slop | Below the 48 dp rule (A-21) |
| `Screen` | `primitives.tsx:383` | 14 / 10 | header, footer, tint | — | Top gradient wash 360 dp tall; status-bar scrim at 94 % white |
| `PageHeader` | `primitives.tsx:471` | 3 / 3 | kicker, right | — | In-content title, not a top app bar |
| `SectionHead` | `primitives.tsx:485` | 4 / 2 | accent, right | — | Overrides `title` to 22 |
| `Row` | `primitives.tsx:500` | 10 / 1 | pressable or static | 56 | Mint icon tile on every row |
| `Divider` | `primitives.tsx:548` | 20 / 7 | — | — | |
| `Attribution` | `primitives.tsx:553` | 4 / 4 | — | 32 + 8 slop = 48 | |
| `Notice` | `primitives.tsx:571` | 40 / 11 | neutral, warning, danger | — | The app's error, empty and information surface |
| `Skeleton` | `primitives.tsx:617` | 18 / 7 | — | — | Static grey block, no shimmer; label "Loading" |
| `Gradient` | `gradient.tsx:16` | 11 / 5 | 8 named, `glow` | — | `glow` adds a radial highlight (welcome, connect card) |
| `AssetMark` | `coin.tsx:22` | 5 / 5 | size | — | Hand-drawn BTC, ETH, SOL marks |
| `CoinMark` | `coin.tsx:9` | 2 / 2 | size | — | Vendored `cryptocurrency-icons` SVGs (BTC, ETH, SOL, USDC) |

Feature-level components that behave like primitives but live in feature folders:

| Component | File:line | Why it matters |
|---|---|---|
| `BackButton` | `features/discover/market-screen.tsx:40` | Imported by six other screens from a screen file. 44 × 44 with 8 slop. Radius written as `100`. |
| `GradeBadge` | `features/signals/signal-card.tsx:30` | A third pill component next to `Tag` and `Chip` |
| `Wordmark` | `features/onboarding/onboarding-screen.tsx:127` | The brand mark is a text glyph "↗" on a gradient tile, not an asset |
| `LivePrices` | `features/onboarding/onboarding-screen.tsx:160` | Hard-coded glass card |
| `SignInPanel` | `features/auth/sign-in-panel.tsx` | Title and button both read "Sign in with Solana" (lines 97, 107) |
| `ChallengeCard` | `features/play/challenge-card.tsx` | Used by onboarding and Play |

Missing from the set: a top app bar, a list / grouped-rows container, a text field, a bottom sheet or dialog, a destructive button, a toast or snackbar in tradefolio styling, a dedicated empty-state and error-state component (both are `Notice` today), and a progress indicator other than `ActivityIndicator` (2 uses) and `Skeleton`.

### 2.6 Duplicated components

| What | Copies | Detail |
|---|---|---|
| **Component system** | 2 | tradefolio primitives, and the starter template's HeroUI Native components. 16 files import `heroui-native`; 15 files use `className` (90 uses). Two of the template screens are in the release build: the connected-wallet card on Profile (`features/wallet/wallet-feature-account.tsx`, HeroUI `Card` + `Chip` + Ionicons) and the Activity screen (`features/wallet/wallet-feature-activity.tsx`, 24 `className` uses, raw `<Text>`, `uppercase`, `text-blue-600`). See A-05. |
| **Card** | 2 | `Card` in `src/ui/primitives.tsx:30` and HeroUI `Card` in the wallet files |
| **Chip / pill** | 5 | `Chip`, `Tag`, `Eyebrow`, `GradeBadge`, and HeroUI `Chip` ("Seeker verified") |
| **Asset logo** | 2 | `AssetMark` (hand-drawn, on Discover, market and signal screens) and `CoinMark` (vendored CC0 files, on swap and futures screens), both in `src/ui/coin.tsx`. The Licences screen credits `cryptocurrency-icons`, but the marks users see on Discover are the hand-drawn ones. The brief bans improvised cryptocurrency logos (A-11). |
| **Icon family** | 2 | Lucide through `Icon`, and Ionicons in 10 template files (`wallet-outline`, `power`, `time-outline`, `open-outline`, `refresh-outline` …) |
| **Feed card** | 2 | `features/discover/market-card.tsx` and `features/signals/signal-card.tsx` each build a card with asset mark, title and a pill; `features/discover/setup-feed.tsx` and `features/signals/signal-feed.tsx` each build a feed |
| **Connect / sign-in entry** | 3 | Gradient "Connect a Solana wallet" card (`profile-screen.tsx:94-115`), `SignInPanel` (`auth/sign-in-panel.tsx`), and `WalletUiConnectButton` (`wallet/ui/wallet-ui-connect-button.tsx`) |
| **Theme** | 2 | `src/theme/tokens.ts` and `features/shell/data-access/use-theme.ts` (which also drives the status-bar icon colour, A-03) |
| **Screen shell** | 2 | `Screen` and the template's `shell-ui-page.tsx` |
| **Type role** | 2 | `micro` and `eyebrow` are identical apart from colour |

Unused or dead:

- `features/settings/settings-feature-entry.tsx`, `features/tools/tools-feature-entry.tsx`, `features/shell/ui/shell-ui-page-header.tsx`, `features/cluster/ui/cluster-ui-select.tsx`: no importer found.
- `@expo-google-fonts/instrument-serif` is still in `mobile/package.json:39`; `src/theme/fonts.ts` no longer loads it. The Licences screen still lists it (A-24).
- `mobile/package.json` still says `"version": "0.0.0"` with the starter's display name and description. The Profile footer prints that version (`profile-screen.tsx:247`, A-02).

### 2.7 Icons

- **Lucide**, 59 icons, vendored as path strings (`src/ui/icons.generated.ts`, lucide-static 1.80.0, ISC). Every one is referenced at least once.
- **Ionicons** from `@expo/vector-icons`, in 10 template files. Visible in release on Profile (wallet card: `wallet-outline`, `power`) and Activity.
- **Coins**: 4 vendored SVGs (BTC, ETH, SOL, USDC) and 3 hand-drawn marks.
- **Brand mark**: the text character "↗" (`onboarding-screen.tsx:142`). The same arrow shape is used for "price up" (`arrow-up-right`, `onboarding-screen.tsx:202`) and for Long direction, so the logo and a data symbol are the same glyph (A-18).
- Tab icons: `compass`, `circle-play`, `user` at 22 (`app/(tabs)/_layout.tsx`).
- One icon, two meanings: `book-open` is the row icon for both "Methodology & limitations" and "Licences" (screenshot `app-before-phone/profile-settings-about.png`).

### 2.8 Accessibility properties in source

| Property | Occurrences |
|---|---|
| `accessibilityLabel` | 58 |
| `accessibilityRole` | 46 |
| `accessibilityHint` | 17 |
| `accessibilityState` | 6 |
| `hitSlop` | 4 |
| `Alert.alert` (system dialog) | 4 calls in 3 files (`paper/order-result.tsx`, `paper/paper-screen.tsx`, `profile/profile-screen.tsx:44`) |

The primitives set role, label and state consistently. The gaps are in the template files (the disconnect control has a label but no size) and in controls below 48 dp (A-21). No screen reader was run.

---

## 3. Website (`web/`)

### 3.1 Tokens defined (`web/src/main.css:10-56`)

39 custom properties: 18 colours, 7 gradients, 4 font stacks, 6 shadows, 2 easings, 2 layout values (`--container` 1152 px, `--gutter` 24 px). There are 308 `var()` uses.

- Defined and never used: `--brand-700`, `--brand-300`, `--night`, `--f-serif`.
- Redefined later: `--f-display` is set to Instrument Sans at line 38 and replaced by General Sans at line 638.
- No token for font size, spacing, radius or breakpoint.

### 3.2 Literals outside the token block

| | Total | Distinct | Notes |
|---|---|---|---|
| Hex colours | 140 | 43 | `#fff` ×56, `#f5faf7` ×7, `#4f625b` ×7, `#000` ×6, `#0b4134` ×6, `#eaf3ee` ×5; focus-ring colours `#1b8f6d` and `#9ef0cf` are literals |
| `rgb()/rgba()` | 102 | 64 | mostly white and ink at assorted alphas |
| Gradients | 39 | — | 7 are tokens, 32 are written inline |
| `box-shadow` rules | 52 | 40 | 6 shadow tokens exist |
| `border-radius` values | — | 27 | 100px ×21, 50% ×13, then 22, 26, 14, 18, 20, 16, 44, 40, 12, 48, 32, 4, 8, 9, 10, 30, 34, 42, 50, 53 … |
| Spacing in px | — | 61 | 10 (×42), 8 (×37), 6 (×27), 12 (×26), 14 (×20), 22 (×19); eleven odd values such as 5, 7, 9, 11, 13 |
| `backdrop-filter` | 4 rules | — | lines 109, 126, 211, 512 (glass button, header, float cards, mobile menu) |
| `rotate()` | 18 uses | — | tilted step cards and the phone fan |
| Inline `style="…"` in `index.html` | 30 | — | |
| Media-query conditions | 10 distinct | — | breakpoints at 360, 480, 560, 810, 960, 1000 and 1200 px, plus reduced motion and print |

### 3.3 Type

- Faces: General Sans 500/600 from Fontshare's hosted CSS (`index.html:25-27`), Inter 400/500/600 and Geist Mono 500 self-hosted through Fontsource, Instrument Sans 500/600 as the fallback display face.
- **Instrument Serif italic is imported (`main.css:4`) and no rule applies it.** `--f-serif` has zero uses, and `.serif` is reset to `font: inherit` at line 95. The class `serif` is still on nine elements in `index.html`.
- 23 distinct pixel sizes in the stylesheet (9, 9.5, 10, 10.5, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 26, 30, 36, 44, 52, 64, 150) and seven `clamp()` rules. Measured in the browser at one width: about 19 distinct rendered sizes, 10 px to 302 px.
- Text at 11 px or smaller appears in 34 rules (9 px ×3, 9.5 ×3, 10 ×12, 10.5 ×1, 11 ×15).
- Weights declared in `font:` shorthands: 500 ×56, 600 ×20, 400 ×17.

### 3.4 Components (classes in `web/src/main.css`, uses in `web/index.html`)

| Component | CSS line | Uses | Notes |
|---|---|---|---|
| `.btn` (+ `-primary`, `-light`, `-glass`) | 99, 107-110 | 8 buttons | Gradient fill, inset highlight, tinted drop shadow, pill radius |
| `.eyebrow` | 83 | 10 | Bordered pill with a dot above every section heading (W-07) |
| `.h2` / `.lead` / `.section-head` | 93 | 9 / 9 / 6 | The same head block on every section |
| `.float-card` + `.fc-*` | 210 | 4 cards, 35 `fc-*` elements | Hand-built fake UI cards floating over the hero phone |
| `.m-card` | 252-256 | 4 | "How it works" cards, each rotated |
| `.tile` + `.f-ic` | 314-316 | 4 tiles, 11 icon tiles | Icon-in-rounded-square + heading + text, repeated |
| `.insight` | 369 | 4 | Research cards with circular icon badges |
| `.trust-chip` | 385 | 4 | Chips floating on the Limits panel |
| `.state` | 306, 392 | 4 | 10 px status pills ("Default", "Coming soon", "Always" ×2) |
| `.badge-planned` | 404, 777 | 1 | |
| `.plan-status` | 417 | 2 | Pill-shaped text that looks like a button (W-06) |
| `.price-card` | 399 | 2 | |
| `.phone` / `.phone-screen` / `.phone-fan` | 155, 653 | 7 frames | CSS device frame around real screenshots |
| `.panel` / `.split` | 243 | 3 / 2 | Green media panels |
| `.site-header` | 121 | 1 | Fixed, translucent, blurred |
| `.live-strip` | 757 | 1 | Filled by `/api/latest-signal` |
| `.proof` row | 764 | 1 | "Built on" row |
| `.verify` + `.copy-btn` | 797, 805 | 1 block, 2 buttons | Checksum block; buttons 44 px tall in source since `f73ff0a` |
| `.faq` | 783 | 1 | `<details>` list |
| `.site-footer` / `.footer-word` | 437, 453 | 1 | The wordmark text is "tradefolio" without ".fi" (`index.html:416`, W-01) |
| `.reveal` | — | 55 elements | Scroll-reveal class |

Pill-shaped elements counted in the rendered page: 26. Card-like containers: 25. Icon tiles: 17. Phone frames: 7.

### 3.5 Duplicated components (website)

| What | Copies |
|---|---|
| Pill label | `.eyebrow`, `.state`, `.badge-planned`, `.plan-status`, `.trust-chip`, `.hero-note`, the caption pill in Research: seven classes for one idea |
| Card | `.m-card`, `.tile`, `.insight`, `.float-card`, `.price-card`: five card recipes with different radius, border and shadow |
| Icon badge | `.f-ic` (rounded square), `.fc-ic` (float card), the circular badge in `.insight` |
| Download CTA | Two labels for one link: "Download for Android" (hero) and "Download the APK" (`#get`) |
| App screenshot | `discover.png` is used twice (`#discover` and the fan) |

### 3.6 Icons (website)

31 SVG symbols are defined in the sprite at the top of `web/index.html`; 23 are referenced. **Eight are defined and unused:** `i-feed`, `i-zoom`, `i-flag`, `i-dash`, `i-arrow`, `i-play`, `i-user`, `i-compass`. All are one family (24-unit grid, 1.6 stroke), which is good. `i-check` is used 10 times, `i-history` 5, `i-wallet` 4.

### 3.7 Images

Six app screenshots in `web/public/screens/`, 143 KB to 284 KB each (1.18 MB in total), plus `og.png` 211 KB. They are shown at 0.41 to 0.71 of their native width (W-03).

---

## 4. Contrast of the token pairs in use

WCAG 2 ratios computed from the token values (not sampled from pixels). Normal text needs 4.5, large text and icons 3.0.

| Pair | Ratio | Verdict |
|---|---|---|
| `inkMuted #5F706A` on white | 5.23 | pass |
| `inkMuted` on `page #F5FAF7` | 4.96 | pass |
| `inkMuted` on `grey50 #EDF0EF` (chip, segmented) | 4.56 | pass, no margin |
| `brand #0E5C48` on white | 7.95 | pass |
| `amberInk` on `amberTint` | 6.22 | pass |
| `coralInk` on `coralTint` | 5.91 | pass |
| `up #1B8F6D` on white | 4.04 | fails for small text (percentages) |
| `down #E0604C` on white | 3.53 | fails for small text |
| `flat #8A9893` on white | 3.00 | fails for text |
| white on welcome gradient end `#3E8A70` | 4.14 | fails for the 11.5 px footnote |
| `onDark` (84 % white) on `#3E8A70` | 3.42 | fails for small text |
| `onDarkSoft` (74 % white) on `#3E8A70` | 3.03 | fails for small text |
| Dark status-bar icons on `#0A3A2F` (welcome) | about 1.4 (estimate: icon colour assumed near `#1B1B1B`) | fails (A-03) |
| Website `--brand-400 #4FA889` on white | 2.88 | fails for text |
| Website `#8a938f` on white | 3.16 | fails for text |
| Website `#4f625b` on white | 6.50 | pass |

---

## 5. What this inventory says, in five lines

1. The app has one good primitive file and a second, unrelated component system from the starter template that still reaches release screens.
2. Colour is mostly tokenised; spacing is not (249 literals against 5 token uses) and font size is overridden 31 times.
3. Pills are the most duplicated shape on both surfaces: five components in the app, seven classes on the website.
4. Every app container is a 26-radius bordered, shadowed card; every website section is an eyebrow pill, a heading, a lead and a card grid.
5. Two logo sets, two icon families and two themes exist in the app where one of each is needed.
