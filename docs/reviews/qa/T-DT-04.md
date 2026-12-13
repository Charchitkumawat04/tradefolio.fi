# T-DT-04 · QAS — FAIL (signal notice)

**Required fix:** At `web/index.html:113`, append “You decide and trade at your own risk in other apps.” to the hero signal notice. The rendered ETH example ends after the two sentences required by `PRODUCT.md:43–44`. The shorter wording inside the FAQ (`web/index.html:270`) is not on the signal and omits “in other apps.” `AGENTS.md:21` and `docs/ADR/0003-live-signals.md:66–68` require the full notice on every signal, including on the landing page. `docs/ADR/0004-in-app-swap.md:5` preserves that wording. EL should restore it and QAS should recheck the rendered card. No source changed in this review.

## Scope and revisions

Reviewed `0ccec8dce21354adf795d7ded5028c6582bba0ab` in `.worktrees/eng` read-only. `main` advanced from `3a9c1cc` to `e0e516ab8aac62833f05258c5e2d289cc7dfb4e2` during inspection; no web change between them. `agent/eng` was already `7b060d7b504fd8c3f17226b5351dc7dd15db1a12`. Its web tree equals the pin. Both two-dot web patches against main have stable ID `c44c7dabda17901d8daff0522d58d15483d685b2`.

| Check | Verdict | Evidence |
|---|---|---|
| T-DT-04 changed only allowed paths | PASS | From merge base `3a9c1cc` through `d40998e` and `0ccec8d`: `web/index.html`, both web package manifests, `web/src/main.css`, `web/src/main.js`, nine PNGs under `docs/design/evidence/T-DT-04/` and `docs/handoffs/T-DT-04.md`. |
| Entire branch tip limited to T-DT-04 paths | FAIL | Do not treat the whole branch as this task. Later T-DT-05 commits `257c778` and `7b060d7` add 15 docs files and touch 33 mobile files. Separately, the two-dot comparison of current main to the pin includes 16 unrelated main-side design/doc differences, not edits by T-DT-04. |
| New packages and licences | PASS | `@fontsource-variable/libre-franklin` **5.3.1** and `@fontsource-variable/literata` **5.3.1**. Lockfile entries at `web/package-lock.json:56` and `:65`, installed manifests and both `LICENSE` files agree: SIL Open Font License 1.1 (`OFL-1.1`). |
| New fonts self-hosted, no new third-party request | PASS | `web/src/main.css:11–13` imports Libre Franklin normal and Literata normal/italic. All 19 generated WOFF2 references for those families are `/assets/` paths. Chromium loaded all three Latin faces from the local build with status 200 and external requests blocked. |
| Page entirely free of third-party requests | FAIL (pre-existing) | Chromium attempted the General Sans stylesheet at `api.fontshare.com`. Both Fontshare preconnects and the stylesheet at `web/index.html:25–27` already exist on main. This is not a request from either new package. The probe blocked the stylesheet, so did not test downstream CDN traffic. |
| Clean install | PASS | Independent `npm ci` exit 0, 22 packages added, 23 audited, 0 vulnerabilities reported. npm warned about an unapproved `fsevents@2.3.3` install script; no approval granted. |
| Production build | PASS | Independent `npm run build` exit 0; Node v26.5.0, npm 11.17.0, Vite 8.3.8, 5 modules, 296 ms. Built from a fresh archive of the pin, not EL's working directory. |
| CoinGecko secret scan | PASS | Zero matches at the pin, branch tip and in the fresh `dist/` for the repository's `CG-` pattern. Search exit 1 means no matches. This is a pattern check, not a history-wide audit. |
| Both PRODUCT.md notices | PASS | Visible together in the rendered hero, `web/index.html:113`: “Historical research, not financial advice. Past results don’t guarantee future results.” The apostrophe is typographic as on main. |
| Full per-signal notice | FAIL | Missing the final sentence; see required fix. |
| Both SHA-256 values | PASS | `web/index.html:315,319` and `dist/index.html:316,320` retain the exact main values below. Text comparison only, not verification of a downloaded APK. |
| Hero vs published screenshots | PASS | `web/index.html:106–111` and the rendered example match the ETH breakout cards in `docs/submission/screenshots/05-discover.png` and `06-discover-signal-card.png`: ETH/USD, hourly, 12 Dec 15:00 UTC, 24h high, long, no edge after costs, Plan 1 sample 2,781 in 2020–2025, stop first. The cards do not print the trigger year. `07` and `08` concern the different 72h rule. |
| No added edge, accuracy or return claim | PASS | The hero reports a resolved example, not a successful strategy. `web/index.html:111,134,274` explicitly report no edge or no rules passing after costs. No new accuracy or return claim in the diff. |
| APK download destinations | PASS | All four APK links (`web/index.html:85,87,98,308`) and all four rendered hrefs equal `https://github.com/Charchitkumawat04/tradefolio.fi/releases/latest`. Footer `#get` is section navigation, not an APK link. No download followed. |
| Worker and security headers unchanged | PASS | Empty diff for `web/worker.js`, `web/wrangler.jsonc` and `web/public/`; no tracked `web/public/_headers` on either side. JSON `nosniff` remains at `web/worker.js:28`. No HTML policy change. No deployment or live response-header check. |

APK: `ad80a110c9291e27fcfb325f1dd021a65b0773e0bf7fe728885d226356320dc8`  
Signing certificate: `fbad4bb13ed6b3bf3366b9f527d5474b771fb8650dad306050e91f3555ad60ca`

## Verification commands

From `.worktrees/eng` in zsh. Brackets give exit codes in pipeline order; output counts prevent printing potential secret matches. Screenshots 05–08 were read directly with `view_image` after checking the files against the pin.

```text
[0] git --no-optional-locks status -sb
[0] cat docs/tasks/T-DT-04.md
[0] git rev-parse HEAD main agent/eng
[0] git diff main..agent/eng --stat
[0] git rev-parse main agent/eng 0ccec8d
[0] git log --oneline main..agent/eng
[0] git merge-base main 0ccec8d
[0] git diff --name-status main..0ccec8d
[0] git diff --name-status main...0ccec8d
[0,1] git diff --name-only main...0ccec8d | rg -v '^(web/|docs/design/evidence/T-DT-04/|docs/handoffs/T-DT-04\.md$)'
[0,0,0] git diff --name-only main..0ccec8d | rg -v '^(web/|docs/design/evidence/T-DT-04/|docs/handoffs/T-DT-04\.md$)' | wc -l
[0,0,0,0] git diff --name-status 0ccec8d..agent/eng | cut -d/ -f1 | sort | uniq -c
[0] git diff --name-only 3a9c1cc..e0e516a -- web
[0] git diff --exit-code 0ccec8d..agent/eng -- web docs/submission/screenshots PRODUCT.md
[0] git diff --exit-code 0ccec8d -- docs/submission/screenshots docs/design/evidence/app-before
[0,0] git diff main..agent/eng -- web | git apply --stat
[0,0] git diff main..agent/eng -- web | git patch-id --stable
[0,0] git diff main..0ccec8d -- web | git patch-id --stable
[0] git show 0ccec8d:PRODUCT.md
[0] git show 0ccec8d:web/package.json
[0] git diff main..agent/eng -- web/package-lock.json web/src/main.js
[0,0] git diff -U0 main..agent/eng -- web/index.html | rg '^\+'
[0,0] git diff main..agent/eng -- web | rg '^\+.*(content:|url\(|@import|https?:|fetch\(|\.href|script|redirect)'
[0] git grep -niE 'fontshare|general sans' main 0ccec8d -- web/index.html web/src/main.css
[1,0] git grep -nE 'CG-[A-Za-z0-9]{16,}' 0ccec8d | wc -l
[1,0] git grep -nE 'CG-[A-Za-z0-9]{16,}' agent/eng | wc -l
[0] git grep -nE 'Historical research, not financial advice|Past results don.t guarantee future results|[0-9a-f]{64}|You decide and trade' main 0ccec8d -- web/index.html
[0,0] git grep -nE 'Historical research, not financial advice|other apps|risk in|notice' 0ccec8d -- AGENTS.md docs/ADR/0003-live-signals.md | head -15
[0] git grep -nEi 'notice|wording|risk in other apps|at your own risk|supersed|§7|financial advice' 0ccec8d -- 'docs/ADR/000[4-9]*' docs/RELEASE_CHECKLIST.md
[0] git grep -nE 'none passed|tested on|five years|live signal|2026|edge|accuracy|returns' 0ccec8d -- web/index.html
[0] git diff --exit-code main..0ccec8d -- web/worker.js web/wrangler.jsonc web/public
[0] git ls-tree -r --name-only 0ccec8d web/public
[0] git grep -niE 'security-policy|headers|frame-options|nosniff|strict-transport' 0ccec8d -- web/worker.js web/wrangler.jsonc
[0] git show 0ccec8d:web/wrangler.jsonc
[0] review=$(mktemp -d /private/tmp/tradefolio-T-DT-04.XXXXXXXX)
[0,0] git archive 0ccec8d web | tar -x -C "$review"
[0] cd "$review/web" || exit 1
[0] node -v
[0] npm -v
[0] npm ci
[0] npm run build
```

From the temporary web directory:

```text
[0] cd /private/tmp/tradefolio-T-DT-04.MgkzravJ/web || exit 1
[0] head -n 12 node_modules/@fontsource-variable/*/LICENSE
[0] rg -n '"(name|version|license)":' node_modules/@fontsource-variable/*/package.json
[0] rg -n 'fontsource-variable|example-notice|example-|download|Download|href="http|http-equiv' src/main.css index.html
[0] rg -n 'fontshare|example-notice|apk-sha|cert-sha|releases/latest' dist/index.html
[0] rg -o 'url\([^)]*(libre-franklin|literata)[^)]*\)' dist/assets/*.css
[1,0] rg -n 'CG-[A-Za-z0-9]{16,}' dist | wc -l
```

Runtime probe in the same temporary directory. First invocation exited **1** before navigation (`bootstrap_check_in` permission denied by macOS sandbox). Identical approved retry exited **0**. The synthetic origin served only local build files; external requests were intercepted and aborted.

```sh
node --input-type=commonjs <<'NODE'
const home = process.env.HOME;
const { chromium } = require(home + '/.npm/_npx/d6c95a2c1e52845a/node_modules/playwright-core');
(async () => {
  const browser = await chromium.launch({executablePath: home + '/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell', args:['--host-resolver-rules=MAP * ~NOTFOUND']});
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://review.invalid') { console.log('blocked', url.href); return route.abort(); }
      return route.fulfill({path: 'dist' + url.pathname});
    });
    page.on('response', response => { if (response.request().resourceType() === 'font') console.log(response.status(), response.url()); });
    await page.goto('https://review.invalid/index.html');
    await page.evaluate(() => document.fonts.ready.then(() => true));
    console.log(await page.locator('.hero-example').innerText());
    console.log(await page.locator('a').evaluateAll(links => links.filter(link => /download|apk/i.test(link.textContent)).map(link => link.href)));
  } finally { await browser.close(); }
})();
NODE
```
