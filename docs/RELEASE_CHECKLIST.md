# Release checklist

A release candidate is complete only when every line is ticked with evidence (a file path, a command with its exit code, or a commit hash). A0 fills this in per candidate; nothing is ticked from memory.

Candidate: `<version>` · commit `<sha>` · date `<UTC>`

| # | Gate | Evidence | Done |
|---|---|---|---|
| 1 | Independent UX score is at least 90/100 on the rubric below, per interface | `docs/reviews/ux/<file>` | |
| 2 | Zero unresolved P0 or P1 issues | review files | |
| 3 | Zero known critical security vulnerabilities | `docs/security/` | |
| 4 | Relevant regression tests pass (tsc, vitest, lint, engine and backend suites) | commands and exit codes | |
| 5 | Financial calculations unchanged or re-verified | QAS report | |
| 6 | Wallet authentication (SIWS, sessions) still secure | QAS report | |
| 7 | Research evidence and market data integrity preserved | QAS report | |
| 8 | Before-and-after website screenshots exist | paths | |
| 9 | Before-and-after Android screenshots exist | paths | |
| 10 | Critical user journeys tested on a rendered build | UXR report | |
| 11 | Secret scans empty (repo and APK bundle) | command output | |
| 12 | Founder approval | date and the founder's words | |

## UX rubric (100 points, scored by UXR with evidence for each line)

| Criterion | Points |
|---|---|
| Visual hierarchy | 12 |
| Spacing and layout | 10 |
| Typography | 8 |
| Icon consistency | 8 |
| Information density | 10 |
| Navigation and usability | 12 |
| Onboarding | 12 |
| Brand distinctiveness | 10 |
| Accessibility | 8 |
| Interaction feedback | 5 |
| Copywriting | 5 |

A high score does not replace functional tests or real user feedback. Scores without cited evidence do not count.
