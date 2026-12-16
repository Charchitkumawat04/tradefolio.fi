# T-PD-40 Landing page: proof headline, hero polish, three removals

Owner: DL. Worktree `.worktrees/web`, branch `agent/web` (main merged in). Hard stop 30 minutes.

Founder decisions, 16 Dec:
1. Proof block. Replace the headline "0 of 24 rule-coin pairs passed the test." with
   "We tested every rule before showing it to you." Do not show "0 of 24" as a big number or a tile anywhere in
   this block. The sub-line keeps the fact in plain text:
   "Eight rules, each tested on SOL, BTC and ETH hourly prices from 2020-2025, after fees, spread and slippage.
   None showed an edge after costs, and every signal in the app says so."
   Then one more line: "That is why the app teaches and lets you practise with virtual money, instead of selling signals."
   Link text "The locked result, in the README" becomes "See the full results". The four tiles stay.
   Leave "0 of 24" wording alone in the Questions section if it is there.
2. "Make hero more aesthetic." Your call, inside the current design: composition, depth, light, spacing, type
   scale, the phone and Folio. No new claims, no new copy beyond what is there. Keep it fast and keep reduced motion working.
3. Remove these three strings wherever they appear on the page (and any now-empty wrapper):
   "Signals and lessons are free. Paper trades are virtual."
   "Paper trades are virtual: no deposits, payouts or prizes."
   "Updated 16 Dec 2026"
4. `npm run build` passes. Look at the hero at 390 and 1440 in a real render (scroll reveals blank a full-page
   headless capture; capture the first viewport). Commit with a message starting `T-PD-40`. Reply with a line starting WEB40.
