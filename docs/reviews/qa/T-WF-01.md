# T-WF-01 · Stage 4 · QAS — PASS

Reviewed `agent/eng` at `f73ff0acff6b24ae7237b93752ec22b2082b6910` against `main` at `8ed98580e7a21e94923740ac0ce25b64b9512c84`. No Stage 4 blockers.

- **Scope — PASS.** Only `docs/handoffs/T-WF-01-eng.md` and `web/src/main.css:806` changed. The single CSS replacement increases `.copy-btn` height from 34px to 44px and adds an 88px minimum width.
- **Build — PASS (EL evidence).** I read the committed engineering handoff, not an independent rebuild. EL ran `npm run build` in `web/` and recorded exit 0, built in 259 ms.
- **Secret scan — PASS.** The required pattern returned zero matching lines across `agent/eng`. Exit 1 means no match.
- **Disclosure and checksums — PASS.** `web/index.html` is byte-for-byte unchanged. Lines 112, 337 and 411 retain “Past results don’t guarantee future results” with the same curly apostrophe as `main`. Both SHA-256 strings match `main` exactly:
  - APK (`web/index.html:378`): `ad80a110c9291e27fcfb325f1dd021a65b0773e0bf7fe728885d226356320dc8`
  - Signing certificate (`web/index.html:382`): `fbad4bb13ed6b3bf3366b9f527d5474b771fb8650dad306050e91f3555ad60ca`

## Review commands

Run read-only from `.worktrees/eng`. The scan output was counted without displaying potential secrets. Pipeline exits are in command order.

```text
[0]    git rev-parse main agent/eng
[0]    git diff main..agent/eng --stat
[0]    git show agent/eng:docs/handoffs/T-WF-01-eng.md
[0]    git diff main..agent/eng -- web/index.html web/src/main.css web/src/main.js
[1,0]  git grep -nE "CG-[A-Za-z0-9]{16,}" agent/eng | wc -l
[0]    git grep -nE "Past results don't guarantee future results|[a-fA-F0-9]{64}" main agent/eng -- web/index.html
[0]    git grep -niE 'past results|guarantee|future results' main agent/eng -- web/index.html
[0]    git diff --exit-code main..agent/eng -- web/index.html
[1]    git grep -nE "CG-[A-Za-z0-9]{16,}" agent/eng >/dev/null
```
