# tradefolio.fi landing page

A static single page (HTML + CSS + a little vanilla JS), bundled with Vite 8.3.8. The display face is General Sans, loaded from Fontshare's hosted CSS (`api.fontshare.com`, `cdn.fontshare.com`) under the ITF Free Font License v2.0; the font files are not committed because §02 of that licence forbids redistribution (see `../design/REFERENCE.md`). All other fonts are self-hosted OFL faces from `@fontsource` (Instrument Serif, Inter, Geist Mono, plus Instrument Sans as the display fallback). The Fontshare requests are the only third-party requests at runtime.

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
