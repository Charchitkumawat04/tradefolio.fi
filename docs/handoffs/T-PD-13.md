# T-PD-13: 5 USDC restart fee, app (EL3, branch agent/pay-mobile)

Packet: `docs/tasks/T-PD-13.md`, App section.
- Built against the backend shape in the packet: `restart_fee` on `POST /v1/paper/capital/challenge`.
- EL2's code was not merged here and has not been run against this app.
- Nothing was pushed, deployed or sent to any network, and the physical phone was not used.

## Commits

| Row | Commit | What |
|---|---|---|
| 1 | `35cf379` | `capital/restart-fee.ts` `checkRestartFee`, checked before the wallet opens (details below). The subscription's payee rule is now shared as `isAcceptableRecipient` in `subscription/instructions.ts`. |
| 2 | `c6dc780` | `buildCommitmentTransaction({ fee })`, in this order: our compute budget (limit 200,000), the idempotent create of the recipient's USDC account, transferChecked of exactly 5,000,000, then the note. `assertCommitmentShape` checks that exact shape and refuses any other amount. The USDC create and transfer code moved to `capital/token-transfer.ts`, used by both the payment and the restart. The payment's bytes are unchanged and its tests pass as before. |
| 3 | `3b3a33e` | Wiring and screens (details below). |

**Row 1, what `checkRestartFee` checks:**
- `base_units` is `"5000000"`, `amount` is `"5.00"`, `currency` is USDC, the mint is native USDC, and `decimals` is 6.
- The recipient passes the subscription payee rule: an address, not the wallet, and not a program id or the mint.
- `recipient_token_account` equals the recipient's ATA, derived on the phone.
- Journey 1 must have no fee. A fee of null or absent on journey 2+ is a free restart (the server's `"0"` switch).
- Anything else throws `RestartFeeRefused`.

**Row 3, what is wired:**
- **The note:** `fetchNote` checks the challenge's `restart_fee`, and `prepare` builds with that checked fee only.
- **The balance check** (`useRestartBalances`): at least 5 USDC, and SOL for the fee plus the deposit when the recipient's USDC account does not exist. It uses the same plain messages as the pay screen and disables the button while short or unreadable. `useUsdcBalances` is now shared with the payment.
- **The commitment screen, journey 2+ with a fee:**
  - "Money sent: 5 USDC, the restart fee, to tradefolio.fi. Nothing else."
  - "Restart fee: 5 USDC, to tradefolio.fi · AbCd…WxYz"
  - "Network fee", and the one-time deposit line when the account does not exist.
  - "One payment per restart. Your first journey was free."
  - The button reads "Pay 5 USDC and start journey N".
  - The intro sentence no longer says "sends no money".
- **A refused fee:** the banner "Restart fee not accepted" reads: "tradefolio.fi asked for a restart fee other than 5 USDC, so your wallet was not opened. Nothing was paid. Journey N continues."
- **The kill switch screen:**
  - What happens, line 1 now names the 5 USDC fee.
  - "Restart fee: 5 USDC, to tradefolio.fi", the network fee line, and the one-per-restart line appear before the checkbox.
  - The checkbox reads "I end journey N-1. It stays in my history. I pay 5 USDC to start journey N."
- **Recovery:** the capital flow now has `backendVerdict` (404 `TX_NOT_FOUND` / 422 `TX_FAILED`; the commit endpoint answers both). A sent restart is cleared only when the backend agrees, as for the payment (T-PD-10 F1), so a lost answer never leads to a second signing. The pending record, single send and wallet-changed check are unchanged.

## Tests

| File | Tests |
|---|---|
| `capital/restart-fee.test.ts` | Accepted: the exact fee; journey 1 free; fee switched off. Refused (14 cases): amount, larger amount, shown amount, currency, mint, decimals, wallet, mint or program as recipient, non-address, wrong token account, number type, non-object, a fee on journey 1. |
| `capital/restart-tx.test.ts` | The builder's bytes (program order, accounts, 5,000,000 at 6 decimals, the note). 6 tampered shapes are refused by both the exact-shape check and the T-PD-12 wallet-return check. Fee and no-fee mismatches are refused, and so is a fee of any other amount at build time. |
| `capital/commit-copy.test.ts` | The fee line, button, consent, refusal text, and no refund or profit words. |
| `capital/wallet-flow.test.ts` | 2 tests: a restart record survives a wrong RPC answer (one send); cleared on `TX_NOT_FOUND`. |

**Checks:** tsc exit 0, lint exit 0, vitest exit 0 (73 files, 1179 tests; 71 files, 1146 tests before).

**Diff scan:** no secret, no wallet or recipient address, no phone serial. The only address-like strings are public program ids.

## For A0

1. **The kill switch screen states the fee before any challenge is read.** If the server's `"0"` switch turns the fee off, that screen still says 5 USDC, while the commitment screen shows no fee and the old button. If the switch is ever used, the kill switch copy should follow, or read a flag.
2. **Deploy order:** EL2's backend must accept the five-instruction restart before this app build ships. Otherwise every restart is refused (`TX_EXTRA_INSTRUCTION`), and nothing is written.
3. **A refused restart:** if the backend refuses after the 5 USDC landed, the screen shows "Not recorded" with the signature, kept until "Start again". No refund sentence is shown, as the packet requires.
4. **A late check after the late-report window:** the backend answers `CAPITAL_NONCE_EXPIRED`, and the record stays "Written, not recorded yet". That is safe (no second payment) but needs support.
5. **Not done:**
   - No device run.
   - The screens were type-checked and linted, not rendered.
   - The wording elsewhere (paywall, Profile, web FAQ) is EL's row.
