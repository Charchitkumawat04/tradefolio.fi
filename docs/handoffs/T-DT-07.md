# T-DT-07 handoff: green tokens and primitives, Discover and the evidence screen

EL · branch `agent/mobile` · 13 Dec 2026 · version 0.2.0

This handoff covers A0's instruction of 13 Dec: sections 1 and 2 of `.worktrees/design/docs/design/SIMPLE_CHANGES.md`, with criteria 5 to 8 of `docs/tasks/T-DT-07.md` unchanged. Where the two differ, the change list wins. It replaces the interim handoff, whose blue "Checked" look the founder dropped. **Stopped here as instructed:** T-DT-08 is not started, and the founder's app comments come first.

## Commits

| Commit | Section | What |
|---|---|---|
| `9cc35e2` | 1 | Green tokens, Instrument Sans and Inter, pill controls, the wash, the primitives of §1.6 |
| (this commit) | 2 | Discover (§2.1) and the evidence screen (§2.2), the batch-a screenshots, this handoff |

The earlier blue commits (`1f32cd6`, `94b8aef`) stay in history. Section 1 reworked their tokens and primitives back to green rather than reverting them.

## Section 1: tokens and primitives (`9cc35e2`)

- **Colours** (`src/theme/tokens.ts`):
  - paper #FFFFFF, paperSunk #EDF0EF, ink #0B2A22, muted #5F706A, hairline `line` at 8% ink, lineStrong #7F8E88
  - brand #0E5C48 (pressed #0D4F3E, tint #E2F1EA)
  - up #17735A, down #A8321F; chart candles chartUp #1B8F6D and chartDown #E0604C
  - warn #8A4B00 on #FFF3E4
  - `pencil*` was renamed `brand*` across `src`.
- **Wash:** `gradient.wash`, three stops from #EAF3EE to white over 200 dp, drawn by the new `ui/gradient.tsx` (`Wash`, hidden from accessibility) inside `Screen`. The native stack header takes the wash's first stop.
- **Type:**
  - Instrument Sans SemiBold for display; Inter Regular, Medium and SemiBold for text (`@expo-google-fonts/instrument-sans` 0.4.2 and `@expo-google-fonts/inter` 0.4.2, exact versions, bundled).
  - Literata and Libre Franklin are uninstalled. Geist Mono stays in the chart WebView.
  - Roles follow §1.4. `claim` drops to 16/22 below 380 dp wide.
  - No serif and no italic is left, and a test checks this.
  - The licence entry reads "Instrument Sans, Inter".
- **Primitives:**
  - Button is a pill. Secondary is a paperSunk fill. There is a new `choice` variant (2 dp lineStrong outline). The text variant is brand with no underline.
  - Chip and Segmented are pills.
  - `Note` is the brandTint challenge panel.
  - New `GradeLine`.
  - PressableRow and Row are transparent, with hairlines.
  - Freshness is plain text, with an icon only when the data is stale.
  - Disclosure and Row chevrons are lineStrong.
  - Attribution is brand.
- **Elsewhere:**
  - The active tab is brand.
  - The Profile switch is brand when on.
  - The chart's live, target and label colours are brand.
  - HeroUI's values in `global.css` are mapped to green until T-DT-09 removes HeroUI.

## Section 2: Discover and the evidence screen (this commit)

**Discover** (`discover-screen.tsx`, `signal-feed.tsx`, `signal-card.tsx`, `market-card.tsx`, `setup-feed.tsx`, `feed-view.ts`, `group.ts`)
1. AppBar "Discover" with the freshness line ("Hourly close 11:00 UTC") at the right.
2. Chips "All", "SOL", "BTC", "ETH".
3. `SignalRow`, one press target per row:
   - a 20 dp logo, the ticker and "13 Dec, 06:00 UTC";
   - the claim;
   - the GradeLine;
   - "Historical research, not financial advice."
   - No card, chevron, pill, bar, "/ USD · 1h", "Long", result, percentages or plan count.
   - The rows are **newest first** (see deviations).
4. The summary ("0 of 24 listed…") and the timing line, unchanged, after the rows (§2.1, the 2026-12-13 note).
5. "Markets" and three `MarketRow`s: a 32 dp logo, the name, the ticker, the price and 24h change, and a chevron. They open the coin chart.
6. The full notice once.
7. "Prices are a CoinGecko index, not a price you can trade at.", then "How we test" as its own 48 dp link, then the CoinGecko attribution.
8. Skeletons are SignalRow-shaped, in paperSunk.

**Evidence screen** (`signal-screen.tsx`)
1. Logo, ticker, and date with year.
2. The claim in `claimLarge` (the one heading).
3. GradeLine.
4. "Checked on 2,781 past cases, 2020–2025." (the selected plan's existing count and period; the existing withheld text when the period is not usable).
5. The short notice.
6. Plan 1 | Plan 2.
7. The chart with nothing above it, then the band sentence.
8. Rows for Target, Entry ("Not known yet" while the anchor is provisional), Stop, Time limit and, once over, What happened.
9. The levels sentence.
10. "More" with four closed Disclosures:
    - "How this plan did before" (end text "2,781 cases"; three ink bars with labels, the count, period and "not a probability", "Long only · 1× · Fees and slippage modelled", then the existing past-results rows);
    - "Market context";
    - "Live record" (the result in R after costs, then the existing record);
    - "Chart key" (the touch sentence and the existing key).
11. The order panel.
12. The full notice and the chart attribution.

Removed from this screen: the rule codes, the second headline, local time, the grade explainer sentence, "On the chart", the plan chips, and the "ETH chart" and "Practise on history" buttons.

Numbers and notice text are untouched. Every number shown comes from the same functions as before (`datedOutcomes`, `shortSampleLine`, `pctLevel`, the levels sentence, the market-context and live-record code). The two new strings, `checkedLine` and `casesCount` in `signal-types.ts`, only rearrange the existing count and period years.

## Deviations and decisions for A0 or the Design Lead

1. **Feed order is newest first** (§2.1 and the mock). This replaces A7's order, where evidence-qualified signals came first and "no edge" came last. Each row now states its grade in words. With no qualified signal live today, the visible change is that "Not enough history to judge" no longer sits on top. If A0 wants qualified signals pinned first once they exist, it is one line in `sortGroups`.
2. **Ended signal: no button** (§2.2, PO-5). `unavailablePanel` keeps "This signal is over" and its sentence and drops "See current signals".
3. **Paper bar label unchanged:** "Paper-trade this plan" with one plan, or "Paper-trade plan N" with two. §2.2 writes "Paper trade this plan"; the bar's strings belong with the order sheet and the paper screens, so I left them for T-DT-08.
4. **CoinGecko attribution kept on Discover**, under the index sentence. §2.1 does not list it. It is a licence requirement, so I did not remove it.
5. **Chart touch line:** `TvChart` has a new `hint` prop. The evidence screen turns it off, and the candle read-out shows under the chart while a candle is held. The coin chart screen is unchanged.
6. **Feed state cards** (SOL filter, `03`):
   - The icon tile is gone, and the icon sits inline with the title.
   - When "No reliable setup right now" and "No setups right now" stack, only the first keeps "Practise on history".
   - The wording is unchanged.
7. **gradesDiffer note** ("Plans differ…") is kept on the row when plans have different grades. It is an existing honesty line, and no live signal triggers it today.
8. **The status line** at the top of the old evidence screen is gone. The outcome is in "What happened" and in "Live record".
9. **Two sentences next to the notice are gone** from the evidence screen, as the mock has only the full notice and the attribution there:
   - "Outcome percentages are observed fractions…"
   - "tradefolio.fi never places, routes or signs a trade…"

   The notices themselves are unchanged and present. Say if either sentence should come back inside "How this plan did before".
10. **Offline with cached data shows no banner** (`18`). This is the behaviour from before this task, and `DESIGN.md` section 9 is unchanged.
11. **First-view words:**
    - Evidence 57, against a budget of 60.
    - Discover 115, against a budget of 90, in a 390×844 view. Each row is 22 or 23 words, as in the mock. The mock has three signals; the live feed has five, and more than four fit. See the INDEX.

## Criteria 5 to 8

| # | Status | Evidence |
|---|---|---|
| 5 Targets ≥ 48 dp, contrast | Met | SignalRow and MarketRow are PressableRow and Row, at a minimum of 56. Chips, Segmented, Disclosure and Button are at least 48. "How we test" is now a separate 48 dp target instead of an inline link. Text colours are §1.1 tokens only. On white: ink 15.4:1, brand 8.0, down 6.7, warn 6.8, up 5.8, muted 5.2. On paperSunk (pills): ink 13.4, muted 4.6. |
| 6 Nothing else changes | Held | `git diff 9cc35e2~1 -- mobile/src/features/auth mobile/src/features/data backend contracts packages` is empty. Number functions are unchanged. Every signal still carries the short notice on its row and the full notice on its screen. Swap stays off (`SwapEntry` renders only when enabled, as before). |
| 7 Checks | Pass | `CI=1 npx tsc --noEmit` exit 0; `npx vitest run` 50 files, **816 passed**, none deleted or skipped; `npx expo lint` exit 0 with no warnings. |
| 8 Screenshots | Done | 17 pictures and `INDEX.md` in `docs/design/evidence/app-simple-green/batch-a/`, each looked at. |

## Tests updated (old layout or colour asserted), none deleted or skipped

| File | Change and reason |
|---|---|
| `src/features/profile/licences.test.ts` | Fonts are Instrument Sans and Inter (section 1). |
| `src/ui/type-voice.test.ts` | "No serif and no italic" (section 1). The evidence heading is `claimLarge`, and the second headline is removed (§2.2). |
| `src/features/discover/feed-view.test.ts` | The summary follows the triggers (§2.1 note). `freshnessText` returns one line. |
| `src/features/signals/detail-sections.test.ts` | The section model gains `chart_key` and loses `links`. Four disclosures. `PlanLevels` replaces `PlanCard`. The full notice moved from the feed to Discover's foot. |
| `src/features/signals/signal-copy.test.ts` | The row shows no figures, and the evidence screen uses `checkedLine`, `datedOutcomes` and `shortSampleLine`. The band sentence comes before `ChartKey`, and the key does not repeat it. The withheld-period text is now on the evidence screen. |
| `src/features/paper/unavailable-panel.test.ts` | The ended signal offers no button (PO-5). |
| `src/features/signals/group.test.ts` | Newest first, whatever the grade (§2.1). |

## Left for T-DT-08 and T-DT-09

- `Note` (challenge panel) and Button `choice` exist but have no users yet. The challenge (§3.1) uses them in T-DT-08.
- Play, the paper portfolio, Profile, the coin chart and How we test have the green tokens but their old layouts (`12` to `17`).
- HeroUI and uniwind remain in the starter's settings, tools, cluster and wallet files and in `global.css`. Hex values outside the theme are in those files: `app-cluster-switcher.tsx` #22C55E, `shell-ui-theme-switcher.tsx` and `use-theme.ts`. T-DT-09 removes them.
- Paper bar wording (deviation 3).

## Running

- Metro: `CI=1 EXPO_PUBLIC_API_URL=https://tradefolio-api.tradefolio-backend.workers.dev npx expo start --dev-client --port 8081` in `mobile/`. With `CI=1` there is no file watcher, so restart it after each change.
- Emulator only, `emulator-5554`, `-no-window`. No wallet was connected, nothing was signed and no swap was run.
