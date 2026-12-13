# Agent roles and design-transformation workflow

Founder instruction of 2026-12-13. This extends `MASTER_WORKFLOW_V4.md` and `AGENTS.md`. Where it conflicts with V4 on roles, the session cap or the review lifecycle, this file wins; every hard rule in `AGENTS.md` (no fabrication, secrets, device and money, no spend) still applies unchanged.

The work this serves is `docs/design/DESIGN_TRANSFORMATION_BRIEF.md`.

## Roles

| ID | Role | Model | tmux window | Worktree / branch | Responsibility |
|---|---|---|---|---|---|
| A0 | Orchestrator | Claude Fable 5.2 | Cursor extension (window `0:orchestrator` is its shell) | main checkout / `main` | Product direction, planning, task packets, delegation, acceptance criteria, merges, release candidates |
| DL | Design Lead | Claude Fable 5.2 | `1:design` | `.worktrees/design` / `agent/design` | Brand, UI/UX, design system, onboarding, typography, iconography, visual quality. Audits and specifies. |
| EL | Engineering Lead | Claude Opus 5.5 | `2:engineering` | `.worktrees/eng` / `agent/eng` | Implementation, architecture, integrations, performance, maintainability |
| UXR | Independent UX Reviewer | Codex, GPT 6.3 Astra | `3:ux-review` | `.worktrees/qa` / `agent/qa` | Screenshot-based critique, usability, accessibility, design-quality score |
| QAS | QA & Security | Codex, GPT 6.3 Astra | `4:quant-qa` | `.worktrees/quant` / `agent/quant` | Regression tests, financial calculations, authentication, security, data integrity |

Window `5:monitor` runs `scripts/monitor.sh` and `scripts/supervise.sh`; no model runs there.

Two earlier Sonnet sessions stay open but dormant in `2:engineering`: A4 backend (`.worktrees/api`) and A5 mobile (`.worktrees/mobile`). They hold context from earlier tasks. A0 dispatches them only by an explicit packet; they are not part of the five roles.

Session cap: five active model sessions including A0 (was three). Workers do not spawn further agents.

## File ownership

Only the owner edits a path. Everyone may read everything.

| Owner | Paths |
|---|---|
| A0 | `TASKS.md`, `STATUS.md`, `AGENTS.md`, `CLAUDE.md`, `MASTER_WORKFLOW_V4.md`, `contracts/`, `docs/tasks/`, `docs/AGENT_ROLES.md`, `docs/RELEASE_CHECKLIST.md`, `docs/ADR/`, `scripts/` |
| DL | `PRODUCT.md`, `DESIGN.md`, `docs/design/` |
| EL | `web/`, `mobile/`, `backend/`, `packages/`, `fixtures/` |
| UXR | `docs/reviews/ux/` |
| QAS | `docs/reviews/qa/`, `docs/security/`, `qa/` |
| The task's own agent | `docs/handoffs/<TASK-ID>*.md` |

A task packet may narrow these paths; it never widens them without A0 writing that in the packet. Two agents never hold the same file in open tasks at the same time: A0 checks the `Relevant files` field of open packets before dispatching.

Reviewers never implement. UXR and QAS write findings only; a fix goes back to DL (design) or EL (code). DL and EL never approve their own work.

## Communication

1. A0 writes a packet at `docs/tasks/<TASK-ID>.md` (template: `docs/tasks/TEMPLATE.md`), adds a row to `TASKS.md` and commits to `main`.
2. A0 fast-forwards the worker's branch to `main` and sends the packet path into the worker's tmux pane.
3. The worker writes `docs/handoffs/<TASK-ID>.md` (reviewers write under `docs/reviews/`) and commits on its own branch. Codex cannot commit from a worktree, so A0 commits Codex's files for it.
4. `scripts/supervise.sh` logs every pane to `logs/<window>.log` and raises `ALERT` lines in `logs/events.log` for new handoffs, idle workers, approval prompts and limits. A0 reads those and the pane itself.
5. A0 merges accepted work to `main`. Nothing deploys to production without founder approval.

## Lifecycle for every significant web or app change

1. A0 defines the problem and measurable acceptance criteria.
2. DL audits the existing experience and proposes a solution.
3. EL checks feasibility and implements the approved design.
4. UXR inspects the rendered interface with screenshots and real interactions.
5. QAS validates functionality, accessibility, security and financial integrity.
6. A failed review returns to the responsible agent (DL or EL).
7. UXR and QAS review the correction.
8. A0 consolidates the evidence and prepares the release candidate.
9. The founder approves before production deployment.

A passing build is never a substitute for steps 4 and 5. The loop repeats until the criteria are met or a real blocker needs the founder. A0 escalates architecture changes, security risks, unexpected cost and irreversible operations; it does not escalate routine decisions inside the agreed direction.

## Skills and tools by role

| Skill or tool | Source | Used by |
|---|---|---|
| Impeccable | `.claude/skills/impeccable` | DL (critique, audit, distill, layout, onboard, clarify, polish), A0 |
| Expo `expo-design-system`, `expo-native-ui` | plugin `expo@claude-plugins-official` | DL (specification), EL (implementation) |
| `frontend-design` | anthropics/skills, `.claude/skills/frontend-design` | DL (web direction) |
| `web-design-guidelines` | vercel-labs/agent-skills, `.claude/skills/web-design-guidelines` | DL and EL before handoff of web work |
| Playwright MCP | `@playwright/mcp` (Microsoft) | DL, EL, UXR for web screenshots and interaction |
| Maestro MCP | Maestro CLI (mobile.dev), `maestro mcp` | EL and UXR for Android journeys on the `tradefolio-seeker` emulator |

Maestro installs its own driver apps on the device it controls. It runs against the emulator only. Running it on the founder's phone needs the founder's approval first (`AGENTS.md` rule 12).

## Shared documents

| Asked for | Where it lives |
|---|---|
| PRODUCT.md | `PRODUCT.md` |
| DESIGN.md | `DESIGN.md` (DL writes it in Phase 2 of the brief) |
| AGENT_ROLES.md | this file |
| MASTER_WORKFLOW | `MASTER_WORKFLOW_V4.md` plus this file |
| TASK_BOARD.md | `TASKS.md` |
| DECISION_LOG.md | `docs/ADR/` and `docs/ROUTING_LOG.md` |
| UX_AUDIT.md | `docs/design/UX_AUDIT.md` (DL writes it in Phase 1) |
| QA_REPORT.md | `docs/reviews/qa/QA_REPORT.md` |
| RELEASE_CHECKLIST.md | `docs/RELEASE_CHECKLIST.md` |

## North star

Coinbase-level usability and financial clarity, Duolingo-level brand distinctiveness and healthy learning retention, Linear-level visual discipline, TradingView-level chart clarity, native Android conventions. An original tradefolio.fi identity, not a clone. Retention is built on learning and disciplined decisions, never on trading more.
