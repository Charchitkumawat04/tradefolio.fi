# T-PD-39 Landing page: return to the earlier design, add a "proof" section

Owner: DL. Worktree: `.worktrees/web`, branch `agent/web`. Hard stop: 35 minutes.

Founder, 16 Dec: "the old design of website is much better. Make sure we have the old design. I'm not rigid about the
placement... feel free to think and do creativity." and "have something which builds our authority... it should be real."
The founder pointed at the dark green "0 of 24 rule-coin pairs passed the test." block as the kind of thing they like.

## Do
1. Bring back the visual design of the page as it was before T-PD-38 (`git show a7168e1:web/src/main.css`,
   `a7168e1:web/index.html`): its type, colour, spacing, hero and section style. Keep the v0.2.0 content from T-PD-38:
   Learn, paper trading with leverage, plan / Trading diary / AI Coach, Folio, pricing, questions, the eight new
   screenshots (webp), the download block (v0.2.0-hackathon, 47.6 MB, 16 December 2026, sha 790b6674...dc89).
   Placement is yours. Keep Folio visible.
2. Add an authority section in the style of the dark green "0 of 24" block: large true numbers, one line each, each with
   a link to its proof in the public repo `https://github.com/Charchitkumawat04/tradefolio.fi`. Use only these facts:
   - 0 of 24 rule-coin pairs passed; eight rules, SOL/BTC/ETH hourly prices 2020-2025, after fees, spread and slippage.
   - 2,002 automated tests: 1,608 app, 394 backend (README section 6).
   - Open source; every review is published, including the ones that failed (README section 5, `docs/reviews/`).
   - The APK is signed and its SHA-256 is published; the CoinGecko key is not in the APK or the repo.
   - Market data provided by CoinGecko. Built on the official Solana Mobile template with Mobile Wallet Adapter.
   No user counts, no testimonials, no awards, no partner or "trusted by" wording, no logos of other companies
   beyond the CoinGecko attribution already used. No profit, accuracy or win-rate claims. Do not say reviews "passed".
3. `npm run build` must pass. Screenshot 390 and 1440 after animations settle and look at them.
4. Commit on `agent/web` with a message starting `T-PD-39`. Reply with a line starting WEB39.
