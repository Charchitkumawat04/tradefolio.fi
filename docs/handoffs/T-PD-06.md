# T-PD-06 handoff: statements made untrue by payments and the on-chain commitment

From DL to A0. Started 2026-12-15T01:39Z. Branch `agent/design`, not merged, not pushed.

## Summary

`docs/design/V020_COPY_CHANGES.md` lists every sentence I found on the website and in the app that version 0.2.0 makes untrue or incomplete, with the exact replacement: 11 rows for the website and 12 for the app. It also lists what I checked and found still true, so QAS can see what was looked at.

All five acceptance criteria are met. Nothing in `web/` or `mobile/` was edited.

## What was found

| Kind | Website | App |
|---|---|---|
| "Free" with no limit | Meta description, og description, hero note, download line | none |
| "Nothing is for sale" | "Is it free?" | none |
| "Signing" approves no transaction, said of every signature | "Do I need to sign in?" | The sentence under every sign-in button; one accessibility hint |
| A wallet "only" saves paper trades; sign-in "only" for paper | "Do I need to sign in?" | Two lines in Profile |
| "No real money is ever involved" / "without money" | Two headings | The paper portfolio's introduction |
| Reset of the paper portfolio | none | One sentence, one alert, two labels, one error message |
| Silent about the payment | "Does it hold my money?" | The "Limits" paragraph in How we test; the "Clear local data" alert |

The website section "What changes on the page for v0.2.0" (1.3 of the document) has the new "Is it free?" answer, one new question ("What is the capital commitment?"), six placeholders for A0, and the word count.

## Changed files

- `docs/design/V020_COPY_CHANGES.md` (new)
- `docs/design/PLAN_DIARY.md` (one quoted sentence in (e).1 changed from "Signing moves no funds …" to "Signing in moves no funds …", to match row A1)
- `docs/handoffs/T-PD-06.md` (new)

## Commits

See `git log` on `agent/design`: the commit that adds this file carries all three.

## Commands

| Command | Exit |
|---|---|
| `git merge main -q -m "Merge branch 'main' into agent/design"` | 0 |
| `git show main:web/index.html` to a scratch file, then `grep` for the money and signing words | 0 |
| `grep -rnEi` for the same words over `.worktrees/mobile/mobile/src` (read-only) | 0 |
| `git log -1` and `git status --short` in `.worktrees/mobile` (read-only; clean, at `b69b5f7`) | 0 |
| One `grep` with unquoted `--include=*.ts` | 1 (shell pattern error; rerun quoted, exit 0) |

One command changed directory into `.worktrees/mobile` to run `git log`, `git status` and `grep`. It wrote nothing there. Later commands used the full path instead.

## Measured evidence

- Website word count: 319 today by the Engineering Lead's count; my changes add 1, to 320, by counting the words of each changed sentence (table in 1.3). Not counted in a browser.
- Rows: 11 website, 12 app, 1 string to leave until the backend changes with it, 6 website and 13 app sentences listed as checked and still true.

## Limitations

1. The app tree I read (`b69b5f7`) did not yet hold the payment, commitment or kill switch screens. Their strings are in `PLAN_DIARY.md` and were not checked against code.
2. Line numbers will drift; every row quotes its sentence.
3. The price "12 USDC" is written into three website sentences. The app reads its price from the backend, so the two can disagree if the price changes.
4. The website's screenshots show the three-tab version 0.1.3.
5. The wallet's sign-in text still says "This is a paper-trading app". It is true of the sign-in and is pinned to the backend, so I recommend leaving it for 0.2.0.
6. I could not check whether the Licences screen needs a new entry for payment code.
7. Refunds stay unmentioned.

## Open decisions for A0

1. The visible page names the plan and diary only inside the FAQ, to stay within 320 words. Accept, or raise the limit.
2. "You practise without money" becomes "You practise with virtual money" (twice). The old heading is defensible, since nothing practised with is money, but the paper portfolio now cannot start without a network fee.
3. Whether the sign-in text changes in this release (limitation 5).

## Blockers

None.

## Next dependency

The engineers apply the tables; QAS checks each replacement for truth. The design check for T-PD-01 (criterion 5 of T-PD-02) still waits for the Engineering Lead's screenshots.
