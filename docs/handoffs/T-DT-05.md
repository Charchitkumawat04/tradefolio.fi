# T-DT-05 handoff: app fix batch for v0.1.4

Owner: EL (Claude Opus 5.5). Branch: `agent/eng`.
- Code commit: `257c778`. Screenshots and this handoff are in the next commit.
- No release was built or signed, and nothing was deployed.
- A0 builds, signs and installs the v0.1.4 release.

## Result

All twelve findings in audit §8 batch 2, ranks 1 to 10, are done in `mobile/`. Every change is copy or presentation:
- The sign-in protocol, sessions, backend contracts and engine are unchanged.
- No number shown is changed.
- Swap stays off.

| Rank | Finding | What changed | Where |
|---|---|---|---|
| 1 | A-02 | The Profile footer reads `tradefolio.fi v0.1.4 · paper trading by default`. The version comes from the build (`Constants.expoConfig.version`, which is `expo.version` in `app.json`, and Android's versionName). The backend host is no longer printed. | `profile/about-line.ts`, `profile-screen.tsx`, `app.json`, `package.json` |
| 2 | A-05 | The wallet card is rebuilt from the app's own `Card`, `T`, `Icon`, `Tag` and `Button` instead of the template's HeroUI card and Ionicons. It shows the wallet name in plain words ("phantom-wallet" becomes "Phantom") and the address, and has a labelled **Disconnect** button at the shared 50 dp button height. The disconnect logic and its error toast are unchanged. | `wallet/wallet-name.ts`, `wallet-feature-account.tsx` |
| 3 | A-04 (wording and icon only) | The panel title and button read **Sign in with wallet** with the wallet icon (the pen icon is gone). The secondary text names Solana: "Your Solana wallet signs a one-time message to prove the address is yours." The no-funds sentence is kept word for word. The flow is untouched. | `auth/sign-in-copy.ts`, `sign-in-panel.tsx` |
| 4 | A-11 | When no paper trade can start, the order panel no longer carries the "Paper trade this plan" heading. When the signal is over (resolved, or past its time limit), it says "This signal is over" and offers **See current signals**, which opens Discover. Other reasons keep their own words. "Practise on history" stays below. The eligibility rule is unchanged; its two "over" reasons are now exported constants with the same text. | `paper/unavailable-panel.ts`, `paper-order-card.tsx`, `order-plan.ts` |
| 5 | A-12 | `AssetMark` (Discover cards, market and signal headers) now draws the vendored cryptocurrency-icons 0.18.1 marks (CC0-1.0), the same files the swap and futures screens already used. The hand-drawn ₿, diamond and bars are deleted. An asset without a mark gets its letter on a tile. | `ui/coin-marks.ts`, `ui/coin.tsx` |
| 6 | A-14 | The one-line summary ("0 of 24 listed rule–coin pairs are evidence-qualified. Triggers are shown for transparency.") comes first on Discover, after any warning and before the trigger cards. It now renders at body size in ink. The sentence and its numbers are unchanged; they come from the server's list as before. | `discover/feed-view.ts`, `signal-feed.tsx` |
| 7 | A-03 | The welcome step sets light status-bar icons; the white challenge step sets dark ones. Leaving onboarding returns to the app-wide style. | `onboarding/welcome.ts`, `onboarding-screen.tsx` |
| 8 | A-20 | The welcome footnote is now "Paper trading by default · Past results don't guarantee future results", with no swap promise. The price card reads "Live prices · as of HH:MM UTC", using the oldest `source_updated_ts` of the three quotes so it never claims a newer time than any price has. | `onboarding/welcome.ts`, `onboarding-screen.tsx` |
| 8 | A-18 | One skip and one question. The challenge step keeps its own Skip, which leaves onboarding as V4 §9 requires, and hides the card's "Skip this one" there through a new `allowSkip` prop. Play keeps it. The step heading is now "A real history challenge" rather than a second question; the card asks its own question. | `onboarding-screen.tsx`, `play/challenge-card.tsx` |
| 9 | A-24 | The shared `Segmented` control's segments are at least 48 dp (they were 40). This covers Plan 1 / Plan 2, Challenges / Paper portfolio, and the market and futures switches. | `ui/shared-sizes.ts`, `ui/primitives.tsx` |
| 9 | A-22 | The status-bar scrim is opaque white (it was 94 %). | `ui/shared-sizes.ts`, `ui/primitives.tsx` |
| 10 | A-34 | The Licences list matches what ships: Instrument Serif is gone; the fonts are General Sans, Inter and Geist Mono, which a test checks against `theme/fonts.ts`. Links are named ("Source", "Licence text"…) with a 48 dp target instead of raw URLs. The "Notice" label is removed; the Lightweight Charts NOTICE text itself stays. | `profile/licences.ts`, `licences-screen.tsx` |

## Acceptance criteria

1. **Batch 2, ranks 1–10:** done; see the table above.
2. **Copy and presentation only:**
   - `sign-in.ts`, `use-auth`, the session store, `data/api.ts`, the paper order flow and the engine are untouched.
   - `order-plan.ts` changed only to export two existing reason strings as constants; `canPaperTrade` returns exactly what it did before.
   - No figure was changed.
3. **Coin marks:**
   - They come only from `src/assets/icons/coins` (cryptocurrency-icons 0.18.1, CC0-1.0; `README.md` and `LICENSE.md` sit beside the files).
   - The Licences screen credits them as "cryptocurrency-icons 0.18.1 · CC0 1.0 · SOL, BTC, ETH and USDC marks, unmodified".
4. **Version:**
   - `app.json` `expo.version` and `package.json` are both `0.1.4`; `package-lock.json` was updated by `npm version`.
   - The emulator's installed v0.1.3 release reports `versionName=0.0.0` (from `dumpsys`), which was the root cause: `app.json` had no version.
   - I did not set `android.versionCode`. It stays at Expo's default of 1, as in v0.1.3; A0 decides it at release time.
5. **Checks** (all run in `mobile/`):
   - `CI=1 npx tsc --noEmit` exits 0.
   - `npx vitest run`: 49 files, 813 tests pass. Before this task: 41 files, 773 tests.
   - `npx expo lint` exits 0.
   - No test was deleted or skipped. Prettier was run on the changed files only.
   - The new behaviour has 40 new tests in 8 new files, written first and seen failing before the code existed.
6. **Notices:** `SIGNAL_NOTICE`, the per-card grade and the "Not a forecast" chart label are untouched. The welcome footnote keeps "Past results don't guarantee future results".
7. **Swap:** no swap file was changed, and the Roadmap still lists the in-app swap as not in this build.

### Two existing test expectations changed on purpose

- `discover/feed-view.test.ts`: "keeps the compact summary below the triggers" became "leads with the compact summary, above the trigger cards". This is A-14 itself. The other render-order tests are unchanged and pass.
- `ui/type-voice.test.ts`, two changes:
  - **Onboarding heading:** "You decide." is no longer expected in the onboarding source (A-18 removes that heading). The test now checks the new heading.
  - **Upper-case rule:** the rule that forbids forced upper case now also allows `features/wallet/wallet-name.ts`, which capitalises only the first letter of each word of a wallet slug. I did not dodge the check with `toLocaleUpperCase`.

## Not done, or for others

- **`qa/maestro/app-before/01-onboarding.yaml`** waits for "Up or down? You decide.", which A-18 removes. That flow will time out on v0.1.4 at that step. `qa/` is outside my paths, so I did not edit it. The one-line fix is to wait for "A real history challenge".
- **A-05 on screen.** The new wallet card shows only with a wallet connected. Connecting means approving in the wallet app, which I must not do, so the card is verified by tests and code only. UXR can see it after A0 installs the release, by connecting the emulator's test wallet.
- **Out of scope for batch 2** (no change made): A-06 (the account block), A-13 (pills), A-21 (the ↗ brand mark), A-23 (top app bar), A-28 (glossary), the "Paper portfolio" repetition on Play, and the 32 dp "How we test" link on Discover.

- **A-04, the two-step panel.** With no wallet connected, the panel's button reads "Connect wallet" (wallet icon). Once a wallet is connected, it reads "Sign in with wallet". The two steps were already there, and the packet keeps the flow unchanged, so I changed the wording only. Seen in `after-43-paper-signed-out-p1.png`: the title is "Sign in with wallet", Solana is named, the no-funds sentence is there, and the button is "Connect wallet" because no wallet is connected.

## After-screenshots (debug build, emulator only)

Captured on `emulator-5554` (headless) from a **debug** build of this commit. Never on the physical phone. No wallet was connected and nothing was signed.

How the build was made:
- `expo prebuild -p android` followed by `gradlew assembleDebug`, exit 0. `mobile/android` is git-ignored.
- Metro ran with `EXPO_PUBLIC_API_URL=https://tradefolio-api.tradefolio-backend.workers.dev`, set in the shell only; no `.env` was written.
- Installed with `adb -s emulator-5554`. The emulator's v0.1.3 release had to be uninstalled first because the signatures differ. **A0 reinstalls the signed release.**
- `dumpsys` on the installed debug build reports `versionName=0.1.4`.

Flows:
- The two flows are adapted from `qa/maestro/app-before/` and saved in `docs/design/evidence/app-after/flows/`. Both pass: `maestro test` exit 0.
- They connect the dev client to Metro through the launcher's URL field instead of `launchApp`.
- The grey gear button in the top corner of every screenshot is the dev client's tools button. It is absent from release builds.

| Screenshot | Shows |
|---|---|
| `after-01-welcome.png` | A-03 light status-bar icons on the green welcome; A-20 "Live prices · as of 06:55 UTC" and the footnote without the swap |
| `after-02-challenge.png` | A-18 heading "A real history challenge", one question (the card's), only the top Skip; A-03 dark icons on the white step |
| `after-10-discover-p1.png` | A-14 "0 of 24 listed rule–coin pairs are evidence-qualified…" first, at body size; A-12 vendored BTC mark |
| `after-10-discover-p2.png` | A-22 opaque white status-bar scrim over scrolled cards; A-12 ETH and BTC marks |
| `after-20-signal-top.png` | A-12 vendored mark in the signal header; A-24 Plan 1 / Plan 2 at 48 dp |
| `after-21-signal-order-panel.png` | A-11 "This signal is over" with "See current signals"; no "Paper trade this plan" heading; full notice below |
| `after-40-play-challenge.png` | A-24 Challenges / Paper portfolio at 48 dp |
| `after-43-paper-signed-out-p1.png`, `-p2.png` | A-04 "Sign in with wallet", wallet icon, Solana in the secondary text, no-funds sentence |
| `after-50-profile-footer.png` | A-02 "tradefolio.fi v0.1.4 · paper trading by default", with no host |
| `after-54-licences-p1.png`, `-p2.png` | A-34 named links, General Sans / Inter / Geist Mono, cryptocurrency-icons 0.18.1 CC0 |

Metro was stopped after the captures. The web preview on 4330 was left running, and `web/` was not rebuilt.
