# tradefolio.fi landing page

A static single page (HTML + CSS + a little vanilla JS), bundled with Vite 8.3.8. The page follows the "Checked" design system in `../DESIGN.md`. Its two fonts, Literata and Libre Franklin, are self-hosted by the build from `@fontsource-variable` (SIL OFL 1.1). The page makes no third-party request at runtime; its only external URLs are links (GitHub, CoinGecko).

```sh
cd web
npm ci            # pinned versions from package-lock.json
npm run dev       # http://localhost:4321 (live reload)
npm run build     # static output in web/dist/
npm run preview   # serves web/dist on http://localhost:4321
```

- Source: `index.html`, `src/main.css`, `src/main.js`, `public/` (favicon, social image).
- Design tokens and reference notes: `../design/tokens.json`, `../design/REFERENCE.md`.
- The social image `public/og.png` is rendered from `../design/og/og.html` in Brave at 1200×630.
- Every figure in the mockups is illustrative and labelled as such. There is no email capture, checkout or store badge.
