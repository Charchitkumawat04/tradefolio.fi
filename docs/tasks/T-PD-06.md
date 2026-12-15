# T-PD-06: Statements made untrue by payments and the on-chain commitment

| Field | Value |
|---|---|
| Task ID | T-PD-06 |
| Owner | DL |
| Objective | v0.2.0 adds a real payment (12 USDC a month) and a real on-chain transaction (the capital commitment and the kill switch). Find every sentence on the website and in the app that these make untrue or incomplete, and write the exact replacement |
| Dependencies | `docs/product/DISCIPLINE_BRIEF.md`, `docs/design/PLAN_DIARY.md`; the live website text (`web/index.html` on main); the app's strings on `agent/mobile` (`mobile/src`) |
| Acceptance criteria | 1. `docs/design/V020_COPY_CHANGES.md` with one table per surface (website; app): file and line, the sentence today, why it is no longer true, the replacement. Look in particular for: "free" and "Is it free?"; "no deposits", "never holds funds", "moves no funds", "approves no transaction", "never asks you to sign a transaction"; "nothing for sale"; sign-in explanations; the footer; store or meta descriptions; the Licences or About screens. 2. Replacements keep what is still true and say it precisely: signals, evidence, history challenges and paper trading are free; the plan and diary cost 12 USDC for 30 days with no automatic renewal; signing in still moves no funds; the capital commitment is a real transaction that sends no money to anyone and costs Solana's network fee; tradefolio.fi never holds user funds and never signs for the user; paper trades are virtual with no deposits, payouts or prizes. 3. The website section "What changes on the page for v0.2.0": the new "Is it free?" answer, any new question needed (at most one), the version and size placeholders left for A0, and the word count kept at or under 320. 4. Nothing promises profit; the diary judges discipline. 5. Commit within 30 minutes. |
| Status | IN PROGRESS |
| Relevant files | `docs/design/V020_COPY_CHANGES.md`, `docs/handoffs/T-PD-06.md` |
| Evidence of completion | The document, commit hash |
| Independent reviewer | QAS (truth of each replacement) |
| Review outcome | pending |

## Out of scope

- Editing `web/` or `mobile/`. The engineers apply the table.
