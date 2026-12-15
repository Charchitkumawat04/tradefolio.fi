# T-PD-36 · AI Coach runs on the Claude API instead of OpenAI

Founder decision 2026-12-16. Hard stop: 10 minutes each.

## EL2 (`agent/pay`): backend
Load the `claude-api` skill first and follow it for the request shape, headers and model id.
1. `backend/src/coach/coach.ts` calls the Anthropic Messages API (`POST https://api.anthropic.com/v1/messages`, headers `x-api-key`, `anthropic-version`, `content-type`) instead of OpenAI. Secret `ANTHROPIC_API_KEY`. Without it: `503 COACH_NOT_CONFIGURED`. `OPENAI_API_KEY` is no longer read anywhere.
2. The prompt goes in the top-level `system` field and nowhere else. The untrusted records stay a user-role message before the conversation. `max_tokens` 600. Reply text is the concatenated `text` blocks; `stop_reason` `refusal` or an empty reply gives the fixed fallback sentence.
3. `COACH_MODEL` in `wrangler.toml` = `claude-sonnet-5-5`.
4. Keep everything else: consent, limits, signed assistant turns, output guard, the status-and-code-only upstream log line (read `error.type` from Anthropic's error body), no logging of key or text.
5. Update tests (provider mocked), README and `contracts/openapi.yaml` wording from OpenAI to Anthropic (Claude). Report one line starting with CLAUDEDONE and the sha. Do not deploy, do not set secrets.

## EL3 (`agent/pay-mobile`): app
1. Every user-visible "OpenAI" becomes "Anthropic". Consent sheet text, exactly: "Your messages in this chat and your last 30 paper trades are sent to Anthropic (Claude) to write the reply. Continue?"
2. Bump the coach disclosure version so every wallet is asked again.
3. tsc, lint, vitest. Report one line starting with CLAUDEDONE and the sha.
