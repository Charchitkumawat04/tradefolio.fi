# T-DT-07 handoff (interim): steps 1 and 2 done, step 3 on hold

EL · branch `agent/mobile` · 13 Dec 2026

A0 stopped this packet after step 2 (direction change from the founder: the Checked sample read as cluttered; DL is revising content and density in T-DT-12, and the Discover layout will change). Step 3 (Discover and signal evidence), the batch-a screenshots and T-DT-08 are not started. This handoff covers what is committed.

## Commits

| Commit | Step | What |
|---|---|---|
| `1f32cd6` | 1 | Checked tokens, Literata and Libre Franklin, the §3.2 type roles, mechanical colour, role, radius and spacing renames (§13.1, §13.2), version 0.2.0 |
| `94b8aef` | 2 | Primitives per §7 and §13.3, native stack headers for nested screens, bottom navigation per §7.9 |

## Type families can change in one place

T-DT-12 may change the type families. Two files in `mobile/src/theme/` hold them:

- `fonts.ts` lists the bundled font files.
- The `font` block in `tokens.ts` maps each role (`serif`, `serifItalic`, `sans`, `sansMedium`, `sansSemibold`, `sansBold`, `mono`) to a face.

`ui/text.tsx` and every primitive use only those tokens. The new test `src/theme/fonts.test.ts` fails if:

- a token names a face that `fonts.ts` does not load;
- `fonts.ts` loads a face no token uses;
- any file outside `src/theme` writes a face name.

A family swap is three edits: `fonts.ts`, the `font` block, and the licence entry in `features/profile/licences.ts`, which `licences.test.ts` checks. Colours, radius, spacing and motion are likewise only in `tokens.ts`. The HeroUI theme in `src/global.css` repeats the colour values until T-DT-09 removes HeroUI.

## Criteria status

| # | Status | Evidence |
|---|---|---|
| 1 Tokens, fonts, roles | Done | `tokens.ts`, `fonts.ts`, `ui/text.tsx` (all 16 §3.2 roles plus `mono` at system monospace 13). Fonts come from `@expo-google-fonts/literata@0.4.3` and `@expo-google-fonts/libre-franklin@0.4.2` (exact versions), bundled; no network font request. Only `figure` caps font scaling (1.4). |
| 2 Primitives | Done | See the next section. |
| 3 Discover and signal evidence | **On hold** (A0) | Not started. |
| 4 Coherence | Partly (see grep below) | The leftovers are in step 3 code (signal card, chart WebView, rule lines) and in HeroUI files (T-DT-09). |
| 5 Targets ≥ 48 dp, §11 contrast | Primitives done | Button 48/56, Chip 48 target, Segmented 48, Row 56, Attribution 48, bottom nav 64 + inset. Text colours are the §2 tokens only. |
| 6 Nothing else changes | Held | No change to sign-in, sessions, contracts, the engine, any number or any notice text. The `sign-in-panel.tsx` diff is two token renames and one role rename (`git diff 1f32cd6~1 1f32cd6 -- mobile/src/features/auth`). Swap stays off. |
| 7 Checks | Pass at `94b8aef` | `CI=1 npx tsc --noEmit` exit 0; `npx vitest run` 50 files, 816 tests, none deleted or skipped (3 new); `npx expo lint` exit 0. |
| 8 Screenshots | Not done | Waits for step 3. |

## Step 2: primitives (§7, §13.3)

**Kept or rebuilt**
- Note: mark 24 at stroke 2.6 in pencil, in a 36 dp margin column; kind and verdict read as one phrase.
- Button: primary, secondary, text and destructive; 48 dp, or 56 for a screen's main action; radius md; pencil only for primary.
- Chip: a control only; 36 dp inside a 48 dp target; ink fill when selected.
- Segmented: 48 dp, ink selection.
- Row: 56 dp, 24 dp ink icon, no tile.
- Disclosure: a row with `chevron-down`, no box.
- Notice: warning and danger now map to Banner; neutral is plain text.
- Skeleton: `paperSunk`.
- Attribution: underlined text link with an external-link icon, 48 dp target.
- Screen: no gradient wash; the status-bar strip is opaque paper; under a native header it drops its own top padding.

**New**
- `Section` and `PressableRow` replace Card.
- `Banner` (warning, error).
- `Freshness`.
- `AppBar` for tab roots.
- Native stack headers for the nested screens: Chart, Signal, Swap, How we test, Futures, Licences, Roadmap. One option set, `ui/stack-header.ts`.

**Retired**
- Card and PressableCard become Section and PressableRow.
- Tag and Eyebrow become `meta` text.
- LiveDot is gone.
- PageHeader becomes AppBar; the kicker line is dropped.
- IconTile, AssetMark (now CoinMark) and BackButton are gone.
- `ui/gradient.tsx` is deleted.
- The area gradients in the sparkline and candle chart are gone.

**Bottom navigation (§7.9)**
- 64 dp plus the bottom inset, hairline on top.
- Icon 24.
- Active: ink, label 700, stroke 2.5.
- Inactive: muted, stroke 2.

**Vendored icons:** Lucide `x`, `arrow-up`, `arrow-down` and `chevron-down`, from lucide-static 1.80.0 (ISC, the version already vendored). `icons.generated.ts` was regenerated with `node scripts/gen-icons.js`.

## Grep evidence (at `94b8aef`, `mobile/src`, tests and generated files excluded)

| Pattern | Hits |
|---|---|
| `PressableCard`, `<Tag`, `Eyebrow`, `LiveDot`, `IconTile`, `AssetMark`, `ui/gradient`, `LinearGradient` | 0 each |
| `PageHeader`, `BackButton`, `shadow.` | 0 in code (only comments, the `headerBackButtonDisplayMode` option and the starter's `ShellUiPageHeader`) |
| `<Card` | 27, all HeroUI `Card` in the starter's settings, tools and wallet files (T-DT-09 removes HeroUI) |
| Old brand colours, `GeistMono` | `signal-card.tsx:118`, `rule-lines.ts:12–13`, `chart-html.ts:22–23, 42, 130, 146, 155, 184` (all step 3); `app-cluster-switcher.tsx:55` `#22C55E` (HeroUI and Ionicons, T-DT-09) |

## Tests updated (assertions on the old design)

| File | Change |
|---|---|
| `src/ui/type-voice.test.ts` | Instrument Serif check now allows Literata via the claim roles only. Eyebrow role checks now check `meta` and `label`. Sentence-case scan reads `meta` labels and allows real abbreviations (UTC, USD, tickers). The "How we test" title is checked in the stack layout. |
| `src/features/profile/licences.test.ts` | Expects Literata and Libre Franklin. |
| `src/features/profile/about-line.test.ts` | Version 0.2.0. |
| `src/theme/fonts.test.ts` | New (3 tests). |

## Dependencies

- **Added:** `@expo-google-fonts/literata@0.4.3`, `@expo-google-fonts/libre-franklin@0.4.2`.
- **Removed:**
  - `@expo-google-fonts/inter` and `@expo-google-fonts/instrument-serif`;
  - the General Sans `postinstall` and `fonts` scripts and `scripts/fetch-general-sans.sh`, so nothing downloads at install time.
- **Kept:** `@expo-google-fonts/geist-mono` stays until the chart WebView moves to Libre Franklin (step 3).

## Seen on the emulator (dev client, Metro, `emulator-5554`)

- **Discover:** renders on paper in Libre Franklin, with ink chips and the new bottom nav. Its signal cards, boxed grade pill and green and red outcome bar are the old Discover layout, which step 3 replaces.
- **Play:** works. It shows two primary buttons (Up, Down), against "one primary per screen"; the challenge layout is T-DT-08.
- **Profile:** works.
- **Nested screens:** "How we test" shows the native header with the system back arrow. No custom back button.

These were checks, not evidence; the batch-a screenshots wait for step 3.

## Open for A0 and DL

- Where the in-content screen title moved to the native header, the intro paragraph now sits right under it. Roadmap, Licences and Futures show the same.
- The PageHeader kicker is gone on three tab roots. Two of those lines carried information: "Guest · data stays on this device" on Profile and "Practise without money" on Play. They may need a place in T-DT-12's content.
- Untested: a screen reader, font scale 200 %, a physical phone.
