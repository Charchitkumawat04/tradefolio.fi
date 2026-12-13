# T-WF-01: Workflow smoke test on the landing page

| Field | Value |
|---|---|
| Task ID | T-WF-01 |
| Owner | Stage 1 DL, stage 2 EL, stage 3 UXR, stage 4 QAS |
| Objective | Prove the five-role lifecycle in `docs/AGENT_ROLES.md` on one small, real landing-page improvement |
| Dependencies | T-A0-16 |
| Acceptance criteria | 1. DL names one defect in the FAQ or "verify your download" block, with a screenshot, and specifies a fix of at most 15 changed lines with measurable criteria. 2. EL implements exactly that spec; `npm run build` in `web/` exits 0. 3. UXR inspects the rendered page at 390 px and 1440 px and returns PASS or FAIL per DL's criteria. 4. QAS confirms the build, an empty secret scan and that no disclosure or checksum text was lost. |
| Status | RUNNING |
| Relevant files | DL: `docs/handoffs/T-WF-01-design.md`. EL: `web/index.html`, `web/src/main.css`, `web/src/main.js`, `docs/handoffs/T-WF-01-eng.md`. UXR: `docs/reviews/ux/T-WF-01.md`. QAS: `docs/reviews/qa/T-WF-01.md`. |
| Evidence of completion | The four files above, EL's commit hash, screenshot paths |
| Independent reviewer | UXR and QAS |
| Review outcome | pending |

## Context

The landing page source is `web/`. A local preview of current `main` runs at http://localhost:4320 (EL's own build will run on port 4330). The page was last changed in commit `25a8c15` (FAQ, checksum block with copy buttons, footer line).

## Stage 1: DL

Open http://localhost:4320 with the Playwright tools at 390 px and 1440 px wide. Look only at the FAQ section (`#faq`) and the "verify your download" block in the final call-to-action panel. Pick the single most valuable small defect (layout, spacing, type, copy clarity, focus state or touch target). Write `docs/handoffs/T-WF-01-design.md` with: the defect, one screenshot path under `docs/design/evidence/T-WF-01/`, the exact change wanted, and two to four measurable acceptance criteria. Do not edit `web/`. Commit on `agent/design` and stop.

## Stage 2: EL

Read `docs/handoffs/T-WF-01-design.md`. Implement only that change. Run `npm ci` if `web/node_modules` is missing, then `npm run build` in `web/`. Start `npx vite preview --port 4330 --strictPort` in the background and leave it running for the reviewers. Write `docs/handoffs/T-WF-01-eng.md` (changed files, commands with exit codes, commit hash). Commit on `agent/eng` and stop. Do not deploy.

## Stage 3: UXR

Read the design handoff and the engineering handoff. Inspect http://localhost:4330 at 390 px and 1440 px with the Playwright tools; save screenshots under `docs/reviews/ux/evidence/T-WF-01/`. Judge each of DL's criteria from the rendered page, not from the code. Write `docs/reviews/ux/T-WF-01.md` with PASS or FAIL per criterion and any new defect, with severity P0 to P3. Change no other file.

## Stage 4: QAS

In the engineering worktree `.worktrees/eng` (read only): confirm `git diff main..agent/eng --stat` touches only the allowed files, run `npm run build` in `web/` in your own copy or read EL's result and say which you did, run `git grep -nE "CG-[A-Za-z0-9]{16,}" agent/eng` (must be empty), and confirm the notice "Past results don't guarantee future results" and both SHA-256 values are still in `web/index.html`. Write `docs/reviews/qa/T-WF-01.md` with PASS or FAIL and exact commands with exit codes. Change no other file.

## Out of scope

The app, the backend, deployment, any other section of the page.
