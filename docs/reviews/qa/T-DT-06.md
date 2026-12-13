# T-DT-06 · QAS re-review — FAIL

**Hold for correction.** The hero now has the full notice and the clean build made zero third-party requests. The gallery still separates two signal screenshots from the full warning on phones. The shorter copy also loses material cost and paper-trading disclosures and overstates what was tested. The direct APK is authentic against both published hashes, but it does not meet the original `releases/latest`-only rule.

Reviewed 2026-12-13 UTC, read-only in `.worktrees/eng`. Pin `aa31e43ed8bb9da8f98db737dd688e0c5b8d70ec` = `agent/eng`. Comparison `main..aa31e43` against `23f1a1863dae19d4cd0865eb27f590892e2221be`. Main advanced from `f45021c9d32ff4429ae4a0d5af8853ce306af29d` during review; no web difference between those baselines. Unless marked `main`, HTML line numbers refer to the pin's `web/index.html`.

## Required corrections and decisions

1. **Full notice at each signal — FAIL.** Keep the corrected hero at :79. Discover (:110–113) and ETH detail (:114–117) have neither the full warning in their captions nor a programmatic association with it. The one complete gallery warning (:123) follows even the unrelated challenge. At 390 × 844 it starts **1,878 px after the first caption and 955 px after the second**. The short text inside the Discover image is not the full notice. Put the full wording with each signal-bearing figure, including in the stacked layout. The FAQ (:166) is not a signal, but contrary to the handoff it does not contain the complete notice either. See `docs/tasks/T-DT-06.md` criterion 1, `AGENTS.md:21`, `docs/ADR/0003-live-signals.md:66–70`.
2. **Material disclosures — FAIL.** Restore spread alongside fees and slippage (:95,140; `main:257`). The base round trip includes 10 bp spread out of 50 bp (`docs/ADR/0002-data-and-quant.md:23–24`). At :99, distinguish the reference open from a virtual fill **with modelled slippage and fees on both sides** (`mobile/src/features/paper/paper-screen.tsx:204–205`). Historical costs elsewhere do not disclose paper costs. State explicitly that there are no deposits, payouts or prizes (`main:112,202,211–212,345`; `PRODUCT.md:36`). “Virtual” and “never holds funds” answer different questions. Retain the timeout outcome and explain the sample, period and uncertainty without reviving unsupported UI promises.
3. **No new or broadened claims — FAIL.** “Every earlier time” and “Every past trigger” (:95,140) suggest unbounded coverage up to the example. Specify eligible cases in the study window, not all history; distinguish training/validation from a final test. The 24-hour limit is not itself a description of timeouts. At :140, “When the stop and the target fall in the same hour, it counts as the stop” is broader than `main:257`'s tie. A target at the open wins even if the stop is crossed later that hour. The stop-first convention applies when the order inside the bar is unknown (`packages/engine/src/execution.ts:61–77`). Qualify this and the paper-fill statement. No new investment-performance promise found.
4. **Download rule — FAIL against T-DT-04, PASS for asset integrity.** A0 should explicitly accept a versioned GitHub asset instead of `releases/latest` or require compliance with the old rule. The pin addresses the moving-target concern in UXR D04/D05; do not silently mix a moving URL with a fixed hash. Keep version, asset, release notes, size and hashes synchronized on updates.

## Independent checks

| Check | Verdict | Evidence |
|---|---|---|
| Correction commit only changes allowed paths | PASS | Parent → `aa31e43`: `web/README.md`, `index.html`, both package manifests, `src/main.css`, `src/main.js`, three WebPs in `web/public/screens/`, 15 PNGs under `docs/design/evidence/T-DT-06/` and `docs/handoffs/T-DT-06.md`. No other paths. |
| Entire two-dot diff limited to web and allowed docs | FAIL | 9 web files (+436/−1,242), 50 docs and **33 mobile** files. Includes prior T-DT-04/T-DT-05 work and main-side differences, not mobile edits by the correction. Do not integrate the entire branch as T-DT-06. |
| Two new families, versions and licences | PASS | `@fontsource-variable/libre-franklin` **5.3.1** and `@fontsource-variable/literata` **5.3.1**. Lockfile :52,61, installed package manifests and both bundled `LICENSE` files agree: SIL Open Font License 1.1 (`OFL-1.1`). |
| Fonts self-hosted | PASS | `web/src/main.css:5–7` imports Literata normal/italic and Libre Franklin normal. 19 unique local `/assets/` WOFF2 URLs in built CSS. Three Latin faces loaded locally. Fontshare stylesheet and both preconnects removed. |
| Zero third-party runtime requests | PASS | Fresh `dist/`, Chromium, five widths, including lazy images, fonts, FAQ and copy interactions: **0 attempted external requests**, 9 local requests per width (HTML, CSS, JS, three fonts, three images), 0 page errors. Counted before blocking. No external bundle URL; Vite's module-preload helper uses local links. User-initiated external navigation is separate. |
| Clean `npm ci` | PASS | Exit **0**; 18 packages added, 19 audited, 0 vulnerabilities reported. npm warned about the unapproved `fsevents@2.3.3` install script; no approval granted. |
| Clean `npm run build` | PASS | Exit **0**; Node v26.5.0, npm 11.17.0, Vite 8.3.8, 5 modules, 247 ms. New archive, not EL's build or dependency tree. |
| Secret scan | PASS | Repository CoinGecko pattern: **0** matches at pin, branch and fresh `dist/`. Search exit 1 means no match. Not a general history or credential audit. |
| Both mandatory PRODUCT notices | PASS | `PRODUCT.md:43–44`: “Historical research, not financial advice.” and “Past results don’t guarantee future results.” Both rendered at :79,123 with FAQ closed; :237 repeats the second. Typographic apostrophe normalized for comparison. |
| Full hero notice and evidence grade | PASS | :71–79 labels a dated example, “Rule triggered · No edge after costs” and the two sentences above followed by “You decide and trade at your own risk in other apps.” Visible at all five widths. :64 also retains the ADR 0003 no-trading/virtual wording. |
| Full notice wherever a signal is shown | FAIL | Complete at section level, not attached to each screenshot. Geometry and fix above and below. |
| Hero figures vs published app | PASS | :71–77 and rendered text match `docs/submission/screenshots/05-discover.png` and `06-discover-signal-card.png`: ETH/USD hourly, 12 Dec 15:00 UTC, break above the 24h high, long, no edge after costs, Plan 1 of 2, 2,781 cases in 2020–2025, stop first. The card does not print the trigger year; 2026 is capture context, not independently readable there. Not the 72h example. |
| Gallery evidence and image descriptions | PASS | `discover.webp`: BTC insufficient history (353) and no edge (2,461); not universally “no edge.” `evidence-eth.webp`: target +1.5%, stop −1.0%, “Not a forecast”; the band uses 2,768 full 24h paths, Apr 2020–Jul 2025, not the 2,781 plan sample. `challenge-reveal.webp`: SOL −5.57% over 24h after 23 Nov 2026, a past price move, not an app return. |
| No added edge, accuracy or return claim | PASS | :77,112,120,134,148 show a stopped example, different grades, limits of one case, 0/24 qualifying and historical shares, not odds. The 0/24 figure was already on main. `README.md:44–48` reports three failed validation gates and no opened final test; not 24 final-test runs. |
| No other new claims; no material disclosure loss | FAIL | See findings 2–3 and the sentence ledger. New qualifications at :146–148 are helpful but do not replace costs, timeout or virtual-money limits. |
| Both displayed SHA-256 values preserved | PASS | `main:378,382` → :209,213 → built `dist/index.html:210,214`, exact values below. |
| Both APK buttons only point to GitHub `releases/latest` | FAIL | :63,195 (built :64,196) both point to the same versioned asset below. :196 is a separate release-notes tag link, :232 is `#get`; source and data credits are not downloads. No other APK host. |
| Actual APK, size, tag and signing certificate | PASS | Streamed GitHub asset: **48,605,950 bytes** (48.6 MB), digest identical to local signed v0.1.3 APK. `apksigner verify --print-certs` on that byte-equivalent file passed and matched the displayed signer. Tag HTTP 200. No install; this verifies this version, not every release's key continuity. |
| Worker and security headers unchanged | PASS | No diff in `web/worker.js`, `web/wrangler.jsonc` or public files other than the three WebPs. No tracked `web/public/_headers` on either side, no new HTML `http-equiv`; JSON `nosniff` remains at `web/worker.js:28`. Not a live header test. |
| Rendered interactions | PASS | At all widths: no horizontal overflow, reduced-motion scroll `auto`, all three 720 px source images decoded, six FAQ items opened via Enter, 20/20 hash comparisons matched across two buttons × mocked grant/denial × five widths. Not a real OS clipboard or device test. |

**Asset:** `https://github.com/Charchitkumawat04/tradefolio.fi/releases/download/v0.1.3-hackathon/tradefolio-fi.apk`

| SHA-256 | Published and independently checked |
|---|---|
| APK | `ad80a110c9291e27fcfb325f1dd021a65b0773e0bf7fe728885d226356320dc8` |
| Signing certificate | `fbad4bb13ed6b3bf3366b9f527d5474b771fb8650dad306050e91f3555ad60ca` |

**Notice separation.** CSS pixels from each figure's bottom, including caption, to the start of the shared `.shots-notice`. Height 844 px, FAQ closed. These are gaps, not distances measured from the top of an image.

| Width | Discover | ETH detail |
|---:|---:|---:|
| 360 | 1,744 | 888 |
| 390 | 1,878 | 955 |
| 768 | 1,532 | 782 |
| 1,280 | 32 | 32 |
| 1,440 | 32 | 32 |

## Removed disclosure ledger — `main:web/index.html` → pin

Old sentences and meaningful fragments are grouped by original line, including repeated, moved and rewritten wording. Markup and whitespace normalized. **Lost** means not explicit in the new copy, not necessarily that the old claim should be reinstated. Replacement line numbers are on the pin.

### Metadata, hero and examples

| Main | Removed or replaced wording | Disposition |
|---|---|---|
| 7 | “Android app for the Solana Seeker: live rule triggers for SOL, BTC and ETH, each shown with how the same rule did on five years of data, including when there is no edge after costs. Paper trading, free APK. Historical research, not financial advice.” | :8 keeps the limit and notice. |
| 15 | “Crypto signals with receipts: live rule triggers for SOL, BTC and ETH with their tested evidence, losses included. Paper trading. Android app for the Solana Seeker.” | :16 keeps losses, costs and paper trading. |
| 22 | “Live rule triggers for SOL, BTC and ETH with their tested evidence. Paper trading by default. Historical research, not financial advice.” | :23 keeps paper and notice, drops “by default”; :64 stronger for current version. |
| 24–27 | “General Sans is served by Fontshare under the ITF Free Font License v2.0 (§01 permits website use and the Fontshare API; §02 forbids redistributing the files, so they are not committed). See design/REFERENCE.md.” | Obsolete source comment and font links; :25–26 discloses local OFL fonts. |
| 101,106 | “Live rule triggers for SOL, BTC and ETH.” “Live signals for SOL, BTC and ETH, each shown next to how the same rule did on five years of hourly data — even when the honest answer is “no edge after costs”. Practise with paper trades and decide for yourself.” | :62,64,77,79,134 keep scope, negative evidence and choice. |
| 111–112 | “Latest live trigger.” “Free APK for Android and the Solana Seeker. Paper trading only: no deposits, no custody. Past results don’t guarantee future results.” | :64,71,79,170 replace feed with dated example, keep virtual, custody and warning. **Lost: no deposits.** |
| 124–130 | “A real SOL chart, date hidden. Up or down in the next 24h?” “What came first · ETH rule” / “Target 31% Stop 62% Time 6%”. | :99,119–120 keep hidden horizon, not hidden date. Removed percentages without nearby sample; no need to restore. |
| 134 | “No edge after costs. 0 of 24 rule–coin pairs passed the locked test, and the app says so.” | :77,134,139 retain result and precommitment; “locked” dropped. |
| 138–139 | “$10,000 virtual” / “No real money · reset any time”. | :64,98–99 retain virtual; amount and reset omitted. |
| 147–150 | “CoinGecko API market data” / “Solana Mobile Wallet Adapter · Sign in with Solana” / “TradingView Lightweight Charts” / “Open source with published security reviews”. | :174,178,233,238–239 retain sources, wallet sign-in and review link. |

### Method, signals, challenges and research

| Main | Removed or replaced wording | Disposition |
|---|---|---|
| 160 | “Every rule in tradefolio.fi was fixed in advance and tested on past market data: what happened, how often, and how sure we can be. None of the eight rules passed our test after costs on SOL, BTC or ETH, and the app says so.” | :91,95,134,148 keep advance definition and failure. Drop certainty language; historical shares are not probabilities. |
| 163–164 | “Market, timeframe, entry trigger, stop, target and time limit — written down before testing.” “Find each moment the rule fired in historical hourly candles, with trading costs modelled.” | :91,95,134,139–140 broadly retain; bound the replay claim to the study. |
| 165–166 | “Target first, stop first, or timeout. Gains, losses and flat outcomes are all shown.” “Each rule gets a grade from the locked test. Sample size, test window and uncertainty travel with it.” | :77,95,134,139,141,148 retain verdict, an example sample/window, horizon and losses. **Lost: explicit timeout, flat outcomes and general uncertainty/sample context.** |
| 175,184–185 | “Real app screen.” “Rule triggers, with their test results.” “When a tested rule’s condition appears on a completed hourly candle, Discover shows it — with the plan that was tested and its grade. None of our eight rules passed the test after costs, so today every card says “No edge after costs”.” | :91,112,123,134,139 keep event and failure; correctly remove the false universal grade and on-card plan promise. |
| 187 | “Only when the condition appears.” “No trade of the hour and no filler. In past data a rule triggered about once every two days per coin; most hours show nothing.” | :91 keeps event condition and historical frequency; explicit empty hours omitted. |
| 188–189 | “Grade and plan on every card.” “Evidence grade from the locked test, reference entry, stop, target and 24-hour limit, plus how often each came first after past triggers.” “Charts that don’t forecast.” “Charts drawn with TradingView Lightweight Charts on CoinGecko data. The shaded band shows how price moved after past triggers and is labelled “Not a forecast”.” | :95,112,115–116,139,147,238 retain plan terms and band warning, not every-card promise or timeout frequency. |
| 201–202 | “Test your read. Risk nothing.” “Historical challenges and a paper portfolio let you practise judgement on real past markets. No stakes, no prizes, no streak pressure.” | :98–99,120 keep practice without money. Absolute risk claim rightly gone. **Lost: no prizes**, no streak-pressure statement. |
| 207 | “Real app screen. The reveal shows what actually happened, the date, and why one past case says little about the next.” | :119–120,123 retain date in alt, reality and one-case limit. |
| 210 | “Representative cases, including losing and sideways ones — not cherry-picked wins.” | **Lost:** selection and outcome diversity statement; one example does not establish sampling. Do not restore without evidence. |
| 211 | “A virtual balance with pending, open and closed positions, fees and P&L.” | :99 keeps virtual portfolio but **loses paper fees** and position/P&L detail. |
| 212 | “Paper trades are virtual: no deposits, payouts or prizes. Practise here before you decide anything.” | :64,79,98–99 keep practice and choice. **Lost: all three explicit money limits.** |
| 213,216 | “Every answer ends with an explanation of the uncertainty, not a score to chase.” “No speed bonuses, leaderboards or loss-chasing loops”. | :120 retains single-case caution, not general scoring or anti-chasing commitments. |
| 227 | “Open the app to live prices and a history challenge, see live triggers and their evidence in Discover, and practise in Play with challenges and a paper portfolio.” | :91–120 retain trigger/practice distinction, omit navigation and live-price claim. |
| 249 | “Every trigger opens to its two tested plans, what came first after past triggers, the market at the moment it fired, and a live record that can’t be edited.” | :95,139,141 retain two plans and hashed record, not market snapshot or absolute immutability claim. |
| 256 | “Sample first.” “Which market, which years and how many past cases — shown before any percentage.” | :77 provides one example. Universal display-order promise removed appropriately. |
| 257 | “Fees, slippage and spread are modelled in every result. A same-hour tie counts as the stop.” | :95,140 **lose spread and broaden the tie rule**. See findings 2–3. |
| 258–259 | “Two stop / target pairs per rule, both tested. Untested levels aren’t offered.” “Each live trigger is stored with a hash when published and scored later from real candles, losses included.” | :139,141 retained. |
| 261 | “Methodology and limitations are shown in the app, next to every result”. | :138–148 give on-page limits, not a universal in-app placement promise. |

### Money, pricing, sign-in, installation and footer

| Main | Removed or replaced wording | Disposition |
|---|---|---|
| 270–273,277–278 | “No deposits” / “No custody” / “You sign” / “History ≠ promise”. “Built to tell you when there’s no edge.” “A rule that doesn’t hold up is a useful result. Today every rule we tested reads “No edge after costs”, and tradefolio.fi shows it rather than hiding it.” | :77,79,112,134,170 retain custody, warning and failure; correct different grades. **Lost:** no deposits and explicit user signature. |
| 280–281 | “Default · Paper trading first.” “Practise with a virtual balance. Paper trades are virtual.” “Coming soon · Your wallet, your signature.” “Optional SOL ↔ USDC swap from your own wallet. You sign every swap; we never hold funds. Off until its security review is done.” | :64,170 retain virtual, no custody, no app signing and disabled pending review. Optional pair and wallet self-signing omitted. No live swap implied. |
| 282–285 | “History isn’t a promise.” “Historical results do not guarantee future results.” “Risk and costs are never hidden behind a paywall.” “Historical research, not financial advice. You decide and trade at your own risk.” | :79,123,162,166,237 retain or strengthen. |
| 294–310 | “Proposed pricing.” “The app is free today. A paid tier is only a proposal: nothing is for sale, and risk information will never sit behind a paywall.” “$0 / month” / “Everything in the app today, free.” / “Risk and downside, always” / “Free · available now as an Android APK”. | :64,161–162,194 retain free, nothing for sale and risk/cost access. Proposed offer removed with its qualifications. |
| 313–322 | “Premium intelligence · Planned” / “$20 / month, proposed” / “For deeper research once the core app is proven.” / “Everything in Discovery” / “Deeper evidence drill-downs” / “Opt-in alerts when a rule triggers” / “More markets, once their rules are tested” / “Planned · not available to buy”. | Entire proposal removed; no remaining purchasable or unconditional feature claim. |
| 337 | “No. tradefolio.fi is historical research and paper trading. It never places, routes or signs a trade for you. Past results don’t guarantee future results, and you decide and trade at your own risk.” | :166 keeps first part and user risk, adds “in other apps”; past-results warning moved to :79,123,237. |
| 340–341 | “Does any rule have an edge?” “Not today. Eight rules were fixed in advance and tested on SOL, BTC and ETH hourly data; none passed after costs. Each card shows its grade, and the app says “No edge after costs” rather than hiding it.” | :91,112,134 retain failure and individual verdicts. |
| 345 | “No. Paper trades are virtual and there are no deposits. The optional spot swap is switched off until its security review is complete; when it ships, you sign every swap in your own wallet.” | :64,170 retain virtual and security gate, not deposits or explicit future wallet signature. |
| 349 | “It saves your paper trades to your wallet address. Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase. Signing in is optional.” | :173–174 retain all and identify unsigned features. |
| 353 | “Hourly market data from the CoinGecko API, fetched by our server. The API key stays on the server and never ships in the app.” | :178 retained. |
| 357 | “Compare its SHA-256 checksum with the one below and on the release page. Every release is signed with the same key, so updates install over earlier versions.” | :182,196,200–214 drop independent release-page comparison, keep same-key statement, add actual commands and stop-on-mismatch instructions. |
| 369,373 | “Download the free APK from GitHub Releases and open it on your phone; Android will ask you to allow installs from your browser. Sign in with your Solana wallet only when you want to save paper trades. The optional in-app swap stays off until its security review is complete.” “Review the limitations”. | :170,174,194–217 retain facts and put verification before opening. Dedicated limitations link gone; limits at :144–148. |
| 401–402 | “Question every trading edge — and see when there isn’t one.” “Live rule triggers with their tested evidence, plus paper trading, for crypto. Free Android app for the Solana Seeker, built on CoinGecko data.” | :61–64,77,134,178,194,238–239 retain. |
| 411 | “Historical research, not financial advice. Past results don’t guarantee future results. You decide and trade at your own risk.” | :237 keeps only middle sentence in footer; :79,123 expand full warning. |
| 412 | “Signals are live triggers of eight rules fixed in advance; none passed our test after costs on SOL, BTC or ETH, and each card shows its grade. Paper trading is the default and paper trades are virtual.” | :64,91,112,134 retain substance for this build. |
| 412 | “The optional spot swap (SOL ↔ USDC on Solana) is coming soon and is switched off in the current build until its security review is complete: when it ships, you sign every swap in your own wallet, tradefolio.fi never holds your funds or signs for you, and it charges no fee of its own.” | :170 retains off, review gate, no custody or app signing. Drops pair, user signing and no-own-fee assertion; avoid promising future fees while disabled. |
| 412 | “The app screens on this page are screenshots of the real app; the figures beside them come from its published evidence, and the latest-trigger line is read from the live API. The app is built on market data from CoinGecko (opens in a new tab).” | :71–77,123,238–239 retain source and identify version/date. Live-feed disclosure obsolete; static example. |

### Retired image descriptions

These described the old PNGs, not the new screens. Their changed context matters when auditing what nonvisual readers lost.

| Main | Removed alt text | Replacement |
|---|---|---|
| 118 | “tradefolio.fi app screen: a live ETH trigger graded No edge after costs, with its target, stop and reference entry on the chart and the range of past outcomes labelled Not a forecast.” | :115 retains grade, levels and warning. |
| 178 | “Discover screen in the app: a live ETH trigger card graded No edge after costs, showing how often the target, the stop or the time limit came first after past triggers of the same rule.” | :111 gives BTC grades instead; timeout mix omitted. |
| 206 | “A history challenge in the app: 72 hours of real SOL / USD hourly candles with the date hidden and the next 24 hours withheld, with Up, Down and Skip this one buttons.” | :119–120 show reveal, not input choices or 72h window. |
| 232 | “Welcome screen: live SOL, BTC and ETH prices from CoinGecko and the headline Question every trading edge.” | Screen removed; :62,178 retain assets and source. |
| 235 | “Discover screen: a live ETH trigger with its evidence grade and how its tested plans did in the past.” | :111,115 use actual BTC and ETH examples. |
| 238 | “A history challenge after answering: the hidden 24 hours revealed, what happened, and a note that one past case says little about the next.” | :119–120 retained. |
| 254 | “Evidence on a signal: the selected plan with target, reference entry and stop, how the live trigger resolved, and rows for how the plan did before, market context and the live record.” | :77,115,141 retain resolution, levels and hashed record; no claim about unseen rows. |

## Commands and exit statuses

Run from `.worktrees/quant` in zsh. Commands below exit 0 unless annotated; brackets give pipeline component statuses in order. Line numbers in the ledger use the Git blobs, not the current preview. Screenshot comparison was manual, including the two published PNGs and three replacement WebPs named above.

```sh
cd ../eng
git --no-optional-locks status -sb
git rev-parse main aa31e43 agent/eng
git diff --exit-code f45021c..main -- web
git diff --exit-code aa31e43..agent/eng -- web
git diff main..aa31e43 -- web | git apply --stat
git diff --stat main..aa31e43 -- web
git diff --name-status aa31e43^..aa31e43
git diff --name-only aa31e43^..aa31e43 | rg -v '^(web/|docs/design/evidence/T-DT-06/|docs/handoffs/T-DT-06\.md$)' # [0,1] empty
git diff --name-only main..aa31e43 | cut -d/ -f1 | sort | uniq -c
git log --oneline main..aa31e43
git diff --exit-code main..aa31e43 -- web/worker.js web/wrangler.jsonc web/public/_headers
git diff --exit-code main..aa31e43 -- web/public ':!web/public/screens/*.webp'
git diff --exit-code 0ccec8d..aa31e43 -- docs/submission/screenshots
git grep -nE 'CG-[A-Za-z0-9]{16,}' aa31e43 | wc -l # [1,0] 0
git grep -nE 'CG-[A-Za-z0-9]{16,}' agent/eng | wc -l # [1,0] 0
git grep -n 'sha">' main aa31e43 -- web/index.html
git grep -nE 'fontsource-variable|OFL-1.1' aa31e43 -- web/package-lock.json
git grep -nE 'Required notice|Signal wording|Every signal card' aa31e43 -- PRODUCT.md AGENTS.md docs/ADR/0003-live-signals.md
git show aa31e43:docs/tasks/T-DT-06.md
git show aa31e43:docs/handoffs/T-DT-06.md
git show main:web/index.html
git show aa31e43:web/index.html
git show main:web/index.html | rg -n 'alt='
git show aa31e43:web/src/main.js
git show aa31e43:packages/engine/src/execution.ts | nl -ba | sed -n '56,84p'
git show aa31e43:docs/ADR/0002-data-and-quant.md | sed -n '22,25p'
git show aa31e43:mobile/src/features/paper/paper-screen.tsx | sed -n '200,210p'
git show aa31e43:README.md | sed -n '42,52p'
shasum -a 256 ../../dist/tradefolio-fi-5a56520-signed.apk
JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home /opt/homebrew/share/android-commandlinetools/build-tools/37.0.0/apksigner verify --print-certs ../../dist/tradefolio-fi-5a56520-signed.apk | rg -i 'sha-?256' # [0,0]
curl -q -fsSL --proto '=https' --proto-redir '=https' --max-time 90 'https://github.com/Charchitkumawat04/tradefolio.fi/releases/download/v0.1.3-hackathon/tradefolio-fi.apk' | node -e 'const hash=require("crypto").createHash("sha256");let size=0;process.stdin.on("data",chunk=>{hash.update(chunk);size+=chunk.length}).on("end",()=>console.log(size,hash.digest("hex")))'
curl -q -fsSI -o /dev/null -w '%{http_code}\n' --max-time 15 'https://github.com/Charchitkumawat04/tradefolio.fi/releases/tag/v0.1.3-hackathon'
review=$(mktemp -d /private/tmp/tradefolio-T-DT-06.XXXXXXXX) || exit 1
git archive aa31e43 web | tar -x -C "$review"
cd "$review/web" || exit 1
node -v; npm -v
npm ci
npm run build
rg -a 'CG-[A-Za-z0-9]{16,}' dist | wc -l # [1,0] 0
rg -n '"(name|version|license)":' node_modules/@fontsource-variable/*/package.json
head -n 9 node_modules/@fontsource-variable/*/LICENSE
rg -o 'url\([^)]+\)' dist/assets/*.css | sort -u
rg -n 'sha">|preconnect|fontshare|releases/|http-equiv|<script' dist/index.html
rg -n 'https?://|fontshare|fetch\(' dist/assets/*.{css,js} | wc -l
cat dist/assets/*.js
```

Signer diagnostics: the invocation without `JAVA_HOME` using `rg '^Signer #1 certificate SHA-256 digest:'` returned `[1,1]` (no Java); with JDK 17 the same filter returned `[0,1]` because the output names the V2 signer. The successful command above matched the certificate digest. Scratch root: `/private/tmp/tradefolio-T-DT-06.Ocu5SFZl`.

### Runtime probe — exit 0, from the scratch `web/`

```sh
node --input-type=commonjs <<'NODE'
const home=process.env.HOME, {chromium}=require(home+'/.npm/_npx/d6c95a2c1e52845a/node_modules/playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:home+'/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell',args:['--host-resolver-rules=MAP * ~NOTFOUND']});
 try {
 for(const width of [360,390,768,1280,1440]){
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
  const remote=[],assets=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://review.invalid'){remote.push(url.hostname);return route.abort()}
   assets.push(url.pathname);return route.fulfill({path:'dist'+url.pathname});
  });
  await page.goto('https://review.invalid/index.html');
  for(const image of await page.locator('img').all()){await image.scrollIntoViewIfNeeded();await image.evaluate(element=>element.decode())}
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  console.log(width,await page.evaluate(()=>{
   const all=selector=>[...document.querySelectorAll(selector)],end=document.querySelector('.shots-notice').getBoundingClientRect().top;
   const notice="Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps.";
   return {width:document.documentElement.scrollWidth,notices:all('.note-notice,.shots-notice').map(el=>el.checkVisibility()&&el.innerText.replaceAll('’',"'").includes(notice)),gaps:all('.shot').map(el=>Math.round(end-el.getBoundingClientRect().bottom)),links:all('a.btn').map(el=>el.pathname),images:all('img').map(el=>el.naturalWidth),motion:getComputedStyle(document.documentElement).scrollBehavior};
  }));
  if(width===390)console.log(await page.locator('.hero-example').innerText(),await page.locator('a[href^="http"]').evaluateAll(links=>links.map(link=>link.href)));
  for(const summary of await page.locator('summary').all()){await summary.focus();await page.keyboard.press('Enter')}
  const copies=[];
  for(const mode of ['allow','deny']){
   await page.evaluate(mode=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(mode==='deny')throw Error();window.copied=text}}}),mode);
   for(const button of await page.locator('.copy-btn').all()){
    await button.click();copies.push(await button.evaluate(btn=>(btn.innerText==='Copied'?window.copied:window.getSelection().toString())===document.getElementById(btn.dataset.copy).textContent));
   }
  }
  console.log({remote,errors,count:assets.length,open:await page.locator('details[open]').count(),copies});if(width===390)console.log(assets);
  await page.close();
 }
 }finally{await browser.close()}
})();
NODE
```

No deployment, live production-header inspection, native app execution, wallet interaction or sealed-split access. This is the QA/security review, not the separate UXR score. Only the uncommitted QA report is delivered for A0.
