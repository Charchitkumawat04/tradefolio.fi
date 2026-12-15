# T-PD-38 · Landing page for v0.2.0: current product, new screenshots, Folio

Owner: DL, working in `.worktrees/web` on `agent/web` (EL is not using it). Founder request 2026-12-16: "Update the landing page as per latest product information, screenshots, and use mascot in the landing page. Fully aesthetic." Hard stop 02:50 IST. Start: `git merge main`.

## Inputs
- New phone screenshots (1080 × 2340, real app, final build): `web/public/screens/discover.png`, `learn.png`, `lesson.png`, `paper.png`, `ticket.png`, `diary.png`, `coach.png`, `welcome.png`. The older `detail.png`, `evidence.png`, `reveal.png` show the previous design: remove them from the page and delete them.
- Mascot: `docs/design/mascot/out/mascot-hero.png` (1024²) and `mascot-avatar.png`; the vector Folio lives in `mobile/src/features/onboarding/folio.tsx` if you want an SVG. Folio is our own character.
- App design language: `DESIGN.md` sections on cards, glass, the nav pill; brand green `#0E5C48`.

## The page
One page, same language as the app: soft green-tinted background, white large-radius cards, glass header, generous spacing, the app's typefaces. Mobile first; check 390 and 1440 widths. Convert screenshots to WebP at two sizes with width and height set, lazy-load below the fold, phone frames drawn in CSS. Respect reduced motion. Contrast 4.5:1.
1. Hero: headline, one line, the download button, Folio beside it, one phone (Discover).
2. "Learn on real charts" (learn, lesson). 3. "Practise with virtual money" (paper, ticket): long or short, leverage 1× to 125×, plan checked before every order. 4. "Keep yourself honest" (diary, coach): plan, pre-trade check, diary, AI Coach. 5. Folio's eight paradoxes (welcome). 6. What is free and what costs: keep the existing true pricing copy (12 USDC for 30 days, no automatic renewal; 5 USDC per kill-switch restart; first journey free). 7. Evidence and honesty: keep "0 of 24 rule–coin pairs passed" and the method link. 8. Download: keep the block exactly as it is now on main, including version, size, date, tag and the APK SHA-256 and copy button. 9. Footer with CoinGecko attribution and the notices.

## Rules
- True statements only. No profit, accuracy or prediction claims; no "smart money", no testimonials, no user counts, no invented numbers. Paper trading is virtual money. Leverage copy must say it multiplies losses as well as gains.
- AI Coach copy: for plan subscribers; after consent it sends the chat and the last 30 paper trades to OpenAI; feedback on past decisions, not advice; it may be unavailable.
- Keep every existing legal notice, the CoinGecko attribution, the meta tags, and the agent-friendly files (`llms.txt` and similar) in step with the new copy.
- No external requests: fonts and images are local.

## Done when
`npm run build` passes in `web/`. Take screenshots of the built page at 390 and 1440 and look at them; fix what looks wrong. Commit on `agent/web`. Report one line starting with WEB38 and the sha, and the two screenshot paths.
