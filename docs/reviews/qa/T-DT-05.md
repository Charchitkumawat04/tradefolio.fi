# T-DT-05 · QAS — PASS (pinned mobile regression review)

Reviewed `5a565200ffecf6a7a0c036941767993f9ab9eef0` → `257c778125d892ab85055e1433e412ad8a2fc1ed` on `agent/eng`, not the moving working tree. The mobile diff covers 33 files. I read `docs/tasks/T-DT-05.md` and EL's `docs/handoffs/T-DT-05.md` in engineering. All requested offline checks passed. This is not approval of a signed release or its environment.

## Independent checks

| Check | Verdict | Result |
|---|---|---|
| `CI=1 npx tsc --noEmit` | PASS | Exit 0, no diagnostics. |
| `npx vitest run` at `257c778` | PASS | Exit 0, **813/813 tests in 49/49 files**, 0 failed, 0 skipped. |
| `npx expo lint` | PASS | Exit 0, no diagnostics. |
| `npx vitest run` at `5a56520` | PASS | Exit 0, **773/773 tests in 41/41 files**, 0 failed, 0 skipped. |
| No tests deleted or skipped | PASS | All 41 original files remain. Eight added, 40 additional tests. Only two old files changed: `mobile/src/features/discover/feed-view.test.ts:87` retains 19 cases and reverses the summary-order expectation; `mobile/src/ui/type-voice.test.ts:54` retains nine, updates the heading and allows wallet-name capitalization. No new skip, only or todo markers. EL reports test-first development; the single code commit does not establish edit order. |

## Code and security checks

Paths below are relative to `mobile/` unless otherwise stated.

| Check | Verdict | Evidence and boundaries |
|---|---|---|
| Sign-in protocol | PASS | `src/features/auth/sign-in-panel.tsx:93` changes labels and icon only. Connect and `signIn.mutate()` remain separate. `sign-in-copy.ts:6` names Solana and retains the no-funds statement. No other auth logic changed, including SIWS construction and verification. |
| Session and disconnect | PASS | Session storage, active-session selection, sign-out and auth hooks are unchanged. `src/features/wallet/wallet-feature-account.tsx:27` still guards repeated taps, awaits the same disconnect callback and preserves the error path. The shared button disables while loading (`src/ui/primitives.tsx:189`). Only the display name changes, not the address used by wallet hooks. |
| API calls and contracts | PASS | No client, endpoint, request payload, query key, polling interval, backend or contract change. The added `useQuote` subscriptions at `src/features/onboarding/onboarding-screen.tsx:165` share the three row keys at line 196. A mocked QueryObserver check found three initial calls and three more per simulated poll in both versions, not six calls per poll. Observer timers increased from three to six. This is not a native network trace. Onboarding no longer exposes the card's optional SKIP reveal; its existing exit remains. Play retains the action and unchanged reveal mutation (`src/features/play/challenge-card.tsx:50,178`). |
| Engine and paper eligibility | PASS | No changes under `packages/` or `backend/`. `src/features/paper/order-plan.ts:11` extracts two identical reason strings; status, price-level and time-window checks are unchanged. The new unavailable panel navigates to Discover without placing an order (`paper-order-card.tsx:40`). |
| Figures and formatting | PASS | No change to existing prices, percentages, evidence counts, outcomes, levels, challenge offsets, horizons, rounding or formatters. `src/features/discover/feed-view.ts:21` still counts qualified/listed setups from data. `src/features/onboarding/onboarding-screen.tsx:204,210` still uses `usd` and `bpToPct`. The new freshness label uses the oldest finite `source_updated_ts` via existing `utcTime` (`welcome.ts:17`); absent without a usable timestamp. App version and UI dimensions are intentional metadata/presentation changes. |
| Swap off | PASS | Unchanged default-off gate in `src/features/swap/flags.ts:16`; only literal `true` enables it. The local environment did not enable it. Both card and direct screen are gated (`src/features/signals/signal-card.tsx:155`, `src/features/swap/swap-screen.tsx:39`); Roadmap says switched off. All 29 kill-switch tests passed. A0 must verify the actual release build flag. |
| Signal grades and notices intact | PASS | Same as baseline under A0's explicit mobile placement decision `docs/tasks/T-A5-20.md:11` (TXT03). Each trigger has a grade and “Historical research, not financial advice.” visually and in the spoken label (`src/features/signals/signal-card.tsx:129,166`, `signal-types.ts:202,221`). The full three-sentence rule 11 notice remains at `signal-types.ts:14`, rendered at `signal-feed.tsx:120` and `signal-screen.tsx:296`, **not repeated in full on each card**. Detail grade remains at line 213. The chart band retains sample, dates and “Not a forecast” (`src/features/charts/tv/overlays.ts:151`). |
| Coin-icon licence and source | PASS | `src/assets/icons/coins/README.md:2` records `cryptocurrency-icons@0.18.1`; adjacent `LICENSE.md:3` says CC0 1.0 Universal. BTC, ETH, SOL and USDC in `src/ui/icons.generated.ts:67` all matched the trimmed vendored SVGs exactly. `src/ui/coin-marks.ts:5` selects local assets. `src/features/profile/licences.ts:43` credits package, version, licence, four marks and source, rendered by `licences-screen.tsx:12`. |
| Version consistency | PASS | `app.json:23`, `package.json:36`, lockfile root and package entry, resolved Expo config and engineering's generated `android/app/build.gradle:96` agree on **0.1.4**. Android ID `fi.tradefolio.app`. Profile reads `Constants.expoConfig.version` (`src/features/profile/profile-screen.tsx:246`). Native Gradle is ignored, not part of the archive. `android.versionCode` is unset in Expo; generated code remains **1**, separate from `versionName`. A0 owns release numbering. |
| Secret and host leakage | PASS | No CoinGecko pattern matches in the pinned tracked tree. No matching private-key headers, AWS access-key IDs or GitHub token patterns in mobile. No added production API-host literals, environment references or direct fetches. Profile no longer imports or displays `API_URL`; `src/features/profile/about-line.ts:3` formats name and embedded version only. Licence destinations are existing public links. A configured API origin is necessarily available to the client, not a secret. No APK or live logs scanned. |

## Follow-up and limits

- **Non-blocking:** `qa/maestro/app-before/01-onboarding.yaml:17` still waits for the former heading. If reused for v0.1.4, update the selector to “A real history challenge” in a separately authorized task. No flow was edited or run here.
- **Release gate:** A0 should confirm the actual swap flag, signing and version code before distribution. No build, signing, installation, device interaction, wallet action, real transaction or live backend test. The observer probe does not cover device lifecycle changes or retries. Rendered UX belongs to UXR.

## Reproduction and exit codes

`../../mobile/node_modules` was absent from the main checkout (`ls -ld ../../mobile/node_modules` exited 1). I copied engineering's existing `mobile/node_modules` into each independent archive instead. Its tracked lockfile matches the pin, and the baseline lock differs only in the app version. All 1,098 installed package manifests found at lockfile paths matched their locked versions. Node v26.5.0, npm 11.17.0, Vitest 3.2.6. No install or dependency update.

From `.worktrees/eng` in zsh; the two export/copy iterations, directory changes and tool version checks exited 0. `review` resolved to `/private/tmp/tradefolio-T-DT-05.cw6DZ9Wu`. Individual test exits are in the first table.

```sh
review=$(mktemp -d /private/tmp/tradefolio-T-DT-05.XXXXXXXX) || exit 1
set -o pipefail
for rev in 257c778 5a56520; do
  mkdir "$review/$rev" || exit 1
  git archive "$rev" mobile contracts packages | tar -xf - -C "$review/$rev" || exit 1
  cp -R mobile/node_modules "$review/$rev/mobile/" || exit 1
done
cd "$review/257c778/mobile" || exit 1
unset COINGECKO_API_KEY EXPO_PUBLIC_API_URL
export EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npm_config_offline=true
node -v
npm -v
CI=1 npx tsc --noEmit
npx vitest run
npx expo lint
cd "$review/5a56520/mobile" || exit 1
npx vitest run
```

Review commands from `.worktrees/eng`. Brackets are exit codes in pipeline order. Search exit 1 indicates no matches; `git apply --stat` only reads the patch statistics.

```text
[0] git rev-parse 5a56520 257c778 agent/eng
[0,0] git diff 5a56520..257c778 -- mobile | git apply --stat
[0] git diff --exit-code 257c778..agent/eng -- mobile
[0] git diff --exit-code 257c778 -- mobile/package-lock.json
[0] git diff --name-status 5a56520..257c778 -- 'mobile/**/*test*'
[0] git diff 5a56520..257c778 -- mobile/src/features/discover/feed-view.test.ts mobile/src/ui/type-voice.test.ts
[0] git diff 5a56520..257c778 -- mobile/src/features/{auth,discover,paper,signals,wallet} ':!*.test.ts'
[0] git diff 5a56520..257c778 -- mobile/src/features/{onboarding,play} ':!*.test.ts'
[0] git diff 5a56520..257c778 -- mobile/src/features/signals/signal-feed.tsx mobile/src/features/profile/profile-screen.tsx mobile/src/ui/{primitives.tsx,shared-sizes.ts,coin.tsx}
[0] git diff 5a56520..257c778 -- mobile/src/features/profile/licences-screen.tsx
[0] git diff 5a56520..257c778 -- mobile/package-lock.json mobile/app.json mobile/package.json
[0] git diff --exit-code 5a56520..257c778 -- mobile/src/features/auth ':!**/sign-in-panel.tsx' ':!**/sign-in-copy*'
[0] git diff --exit-code 5a56520..257c778 -- mobile/src/features/{data,swap,charts} mobile/src/app mobile/vitest.config.ts backend packages contracts
[0] git grep -nE 'TXT03|notice' 257c778 -- docs/tasks/T-A5-20.md
[0] git grep -n 'SIGNAL_NOTICE\|CARD_NOTICE\|GradeBadge' 257c778 -- mobile/src/features/signals/{signal-card.tsx,signal-feed.tsx,signal-screen.tsx,signal-types.ts}
[0] rg -n 'version(Code|Name)|applicationId' mobile/android/app/build.gradle
[1,0] git grep -nE 'CG-[A-Za-z0-9]{16,}' 257c778 | wc -l
[1,0] git grep -nE 'CG-[A-Za-z0-9]{16,}|BEGIN ([A-Z ]+ )?PRIVATE KEY|AKIA[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[[:alnum:]_]+' 257c778 -- mobile | wc -l
[0,0,1,0] git diff -U0 5a56520..257c778 -- mobile ':!*.test.ts' | rg '^\+[^+]' | rg -i 'API_URL|workers\.dev|localhost|127\.0\.0\.1|10\.0\.2\.2|:8787|EXPO_PUBLIC_|\bfetch\(|api\.' | wc -l
```

From the `257c778/mobile` export, with offline settings as above:

```text
[1] rg -n 'skipIf|runIf|\.skip\b|\.only\b|\.todo\b|\b(xit|xtest|xdescribe)\(' src -g '*.test.ts'
[1] rg -n 'api\.|fetch\(|EXPO_PUBLIC_|API_URL|workers\.dev|localhost|127\.0\.0\.1|10\.0\.2\.2' src/features/profile -g '!*.test.ts'
[0] node -p 'process.env.EXPO_PUBLIC_SWAP_ENABLED === "true"'
[0,0] npx expo config --type public --json | node -e 'let config=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(config.version,config.android.package,config.android.versionCode??"unset")'
[0] node -e 'const lock=require("./package-lock.json").packages; const fs=require("fs");const present=Object.keys(lock).filter(key=>key&&fs.existsSync(key+"/package.json"));console.log(present.length,present.filter(key=>lock[key].version!==require("./"+key+"/package.json").version)); console.log(require("./app.json").expo.version,require("./package.json").version,lock[""].version)'
```

Supplemental checks in the same export, each exit 0. The timer probe uses the copied `@tanstack/query-core` 5.108.7, an in-memory query function and a simulated interval, not a real API.

```sh
node --input-type=module <<'NODE'
import { COINS } from './src/ui/icons.generated.ts'
import {readFileSync} from 'node:fs'
for(const [name,svg] of Object.entries(COINS)) console.log(name, svg===readFileSync(`src/assets/icons/coins/${name.toLowerCase()}.svg`,'utf8').trim())
NODE
node --input-type=module <<'NODE'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const before='../../5a56520/mobile/src/', after='src/'
const tests=root=>readdirSync(root,{recursive:true}).filter(file=>file.endsWith('.test.ts'))
const old=tests(before), current=tests(after)
for(const file of old){assert(current.includes(file));const texts=[before,after].map(root=>readFileSync(root+file,'utf8'));if(texts[0]!==texts[1]){const counts=texts.map(text=>[...text.matchAll(/^\s*(it|test)\(/gm)].length); console.log(file,counts);assert.equal(...counts)}}
console.log(old.length,current.length,current.filter(file=>!old.includes(file)).length)
NODE
node --input-type=module <<'NODE'
import { QueryClient, QueryObserver, environmentManager, timeoutManager } from '@tanstack/query-core'
import assert from 'node:assert/strict'
environmentManager.setIsServer(() => false)
const timers = new Map()
let serial = 0
timeoutManager.setTimeoutProvider({setTimeout,clearTimeout,setInterval(fn,ms){assert.equal(ms,60000);timers.set(++serial,fn);return serial},clearInterval(id){timers.delete(id)}})
for (const copies of [1,2]) {
  const client = new QueryClient({defaultOptions:{queries:{retry:1}}})
  const stop = [], calls = []
  for (let round=0;round<copies;round++) for (const asset of ['SOL','BTC','ETH']) {
    const market = asset+'-USD-1H'
    const observer = new QueryObserver(client,{queryKey:['quote',market],queryFn:async()=>calls.push(asset),staleTime:30000,refetchInterval:60000})
    stop.push(observer.subscribe(()=>{}))
  }
  await new Promise(setImmediate)
  console.log({copies, timers:timers.size, initial:calls.slice()})
  for (const [id,fn] of [...timers]) if(timers.has(id)) fn()
  await new Promise(setImmediate)
  console.log('after poll', calls)
  assert.deepEqual(calls,['SOL','BTC','ETH','SOL','BTC','ETH'])
  stop.forEach(unsubscribe=>unsubscribe()); client.clear()
}
NODE
```
