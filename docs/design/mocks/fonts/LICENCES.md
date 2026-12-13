# Fonts used by the direction mocks

These files are here only so the mocks in `docs/design/mocks/` render the same on any machine. They are not product assets. Nothing under `web/` or `mobile/` loads them.

Fetched on 2026-12-13 (UTC) from Google Fonts with `impeccable font-fetch`, latin subset, variable WOFF2, unmodified.

| File | Family | Used by | Licence stated on Google Fonts |
|---|---|---|---|
| `overpass-latin.woff2` | Overpass (Delve Withrington, Red Hat) | Direction 1, "Notice" | SIL Open Font License 1.1 |
| `libre-franklin-latin.woff2` | Libre Franklin (Impallari Type) | Direction 2, "Checked" | SIL Open Font License 1.1 |
| `literata-latin.woff2`, `literata-italic-latin.woff2` | Literata (TypeTogether) | Direction 2, "Checked" | SIL Open Font License 1.1 |
| `roboto-latin.woff2` | Roboto (Google) | Direction 3, "Plain" | SIL Open Font License 1.1 for the current release; earlier releases were Apache 2.0 |

**Not verified here:** the fetch tool does not download the licence text, so the table repeats what the font catalogue states. Before any of these ships in the app or on the website, Part B must copy the licence file for the chosen family into the repository next to the font, the same way `mobile/src/assets/icons/coins/LICENSE.md` does for the coin marks.
