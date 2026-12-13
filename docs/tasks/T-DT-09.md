# T-DT-09: The app in Checked, batch C (Profile, sign-in, settings, one component system, icon and splash)

| Field | Value |
|---|---|
| Task ID | T-DT-09 |
| Owner | EL |
| Objective | Finish the app transformation: steps 6 and 8 of `DESIGN.md` §14 |
| Dependencies | T-DT-08 handed off (same branch) |
| Acceptance criteria | 1. Profile, settings, Licences and Activity follow §7.6 and §7.8. 2. One sign-in block (§7.15) replaces every other entry: "Sign in with wallet", a wallet icon, Solana named in secondary copy, the sentence that signing moves no funds and approves no transaction. The protocol, the signed message and session handling are byte-for-byte unchanged; show this with a diff of the auth files in the handoff. 3. HeroUI Native and `className` styling are gone from every shipped screen; Ionicons is replaced by Lucide (§6.1). The handoff lists any dependency removed from `package.json`. 4. App icon, adaptive icon and splash follow `docs/design/BRAND.md`, using the assets the Design Lead supplies in `docs/design/brand-assets/` (ask A0 if they are not there yet; do not improvise a mark). 5. Criteria 4 to 8 of T-DT-07 hold (screenshots in `docs/design/evidence/app-checked/batch-c/`). 6. A before-and-after gallery `docs/design/evidence/app-checked/GALLERY.md` pairs each v0.1.3 "before" capture with its Checked "after". |
| Status | TODO |
| Relevant files | `mobile/`, `qa/maestro/`, `docs/design/evidence/app-checked/`, `docs/handoffs/T-DT-09.md` |
| Evidence of completion | As T-DT-07 |
| Independent reviewer | UXR and QAS |
| Review outcome | pending |

## Out of scope

- Wallet-connected and signed-in states cannot be reached on the emulator. A0 captures them on the physical phone with the founder.
- Release build, signing, store listing.
