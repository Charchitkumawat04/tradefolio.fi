# T-PD-43 Landing page: more attractive, less text

Owner: DL. Worktree `.worktrees/web`, branch `agent/web` (main merged in). Hard stop: 40 minutes.

Founder, 16 Dec: "make my landing page more aesthetic with user attracting content and not being verbose".

## Do

1. Cut words. Target: no paragraph over two short lines at 1440; every section reads in five seconds. Headlines short and
   concrete, benefit first ("Practise without risking money", "See every trade the way a coach would"). Remove repeated
   disclaimers: keep the one "Historical research, not financial advice" line near the download and the footer legal line;
   drop duplicates elsewhere. Questions section: keep at most six questions, one or two sentences per answer.
2. Make it more attractive within the current design (green hero, proof block, cards): stronger visual rhythm, larger
   screenshots, fewer bullet lists, one clear call to action repeated at the end ("Download for Android"). Folio stays.
3. Add one short AI Coach section using the real coach behaviour, no screenshot needed if none exists:
   headline "A coach that judges decisions, not results", one line: "Ask about any paper trade. AI Coach quotes your own
   entry, stop and timing, asks what only you know, and draws the trade on its chart." Use only true wording; do not
   claim it improves results or performance.
4. Keep true and unchanged: the proof block facts (tests 2,002, open source, signed APK, CoinGecko data), the download
   block (v0.2.0-hackathon, 47.6 MB, 16 December 2026, sha 790b6674...dc89), pricing (12 USDC for 30 days, no
   auto-renewal, 5 USDC restart). No profit, accuracy, win-rate or user-count claims, no testimonials.
5. `npm run build` passes. Look at the first viewport and three sections at 390 and 1440 in a real render.
   Commit on `agent/web` with a message starting `T-PD-43`. Reply with a line starting WEB43.
