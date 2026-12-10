# Model registry

Measured on this machine 2026-12-10 06:48–06:55 UTC by A0. "Preference" is what V4 asks for; "Resolved" is what the CLI actually returned. Quota is UNKNOWN unless observed.

## Machine
macOS (Darwin 25.5), Apple M5 Pro, 15 cores, 24 GB RAM, 259 GB free. tmux 3.7b, git 2.50.1, node 26.5.0, npm 11.17.0, python 3.9.6, Homebrew 7.0.17, Brave 156.1.98.60. **No Java runtime, no Android SDK, no adb** at kickoff.

## Claude Code — CLI 2.1.337
Auth: `claude.ai` login, subscription type `max`, first-party provider (not API-key billing). Login expiry reported by the CLI: 2026-12-12 17:01 UTC; the founder may need to sign in again mid-project.

| Alias requested | Resolved model | Smoke test | Efforts supported by CLI |
|---|---|---|---|
| `sonnet` | `claude-sonnet-5-5` | OK, exit 0 | low, medium, high, xhigh, max |
| `opus` | `claude-opus-5-5` | OK, exit 0 | low, medium, high, xhigh, max |
| `haiku` | `claude-haiku-5-5` | OK, exit 0 | low, medium, high, xhigh, max |
| (A0 session) | `claude-fable-5-2` | running | set by the host app |

Capabilities seen in `claude --help`: `--model`, `--effort`, `--permission-mode` (acceptEdits, auto, bypassPermissions, manual, dontAsk, plan), `--mcp-config`, `--strict-mcp-config`, `-p/--print` with `--output-format json|stream-json`, `--resume`, `--session-id`, `-n/--name`, `--worktree`. We do not use `bypassPermissions` or `--dangerously-skip-permissions`.

Quota: UNKNOWN. The CLI does not expose remaining Max usage non-interactively; read `/usage` inside an interactive session. The dollar figure in `-p` JSON output is an API-equivalent estimate, not a charge.

## Codex — CLI 0.175.0
Auth: `codex login status` → "Logged in using ChatGPT".

| Path | Resolved model | Provider line | Default effort | Smoke test |
|---|---|---|---|---|
| Founder's `~/.codex/config.toml` as-is | `gpt-5.6-luna` | `openai`, but `openai_base_url` is `http://127.0.0.1:11434/api/codex/v1` (local Ollama 0.40.17 proxy) | xhigh | OK, exit 0, 13,671 tokens |
| `--ignore-user-config` (plain ChatGPT login) | `gpt-6.2-sol` | `openai` | none | OK, exit 0, 10,650 tokens |

Local catalog (`~/.codex/ollama-launch-models.json`): `gpt-5.6-luna`, `gpt-5.6-terra` (adds `ultra`), `gpt-reserve`, `codex-auto-review`, `kimi-k3.1-pro:cloud`. Efforts: low, medium, high, xhigh, max. The plain-login catalog did not print (`codex debug models` returned nothing); its full model list is UNKNOWN.

**Open question for the founder (not blocking Gate 0):** which Codex path is the $20 Plus subscription? The as-configured path goes through a local Ollama proxy whose billing A0 cannot observe. Until told otherwise A0 will dispatch Codex on the plain ChatGPT-login path (`--ignore-user-config -m gpt-6.2-sol -c model_reasoning_effort=high`), because its billing is the ChatGPT login and nothing else. A0 has not modified `~/.codex/config.toml`.

GPT-6.2 availability: `gpt-6.2-sol` resolved on the plain login. Whether a stronger GPT-6.2 variant exists on Plus is UNKNOWN.

Quota: UNKNOWN. Read `/status` in the Codex TUI.

`codex exec` runs non-interactively and rejects approval requests; flags available: `-m`, `-s read-only|workspace-write|danger-full-access`, `-C`, `--json`, `-o`, `--output-schema`, `--ephemeral`. We do not use `danger-full-access` or the bypass flags.

## Browser tooling for design (Claude only)
- Playwright MCP `@playwright/mcp@0.0.86` (Microsoft, Apache-2.0, https://github.com/microsoft/playwright-mcp), run with `--executable-path` pointing at Brave and `--isolated` (in-memory profile: no cookies, no logged-in accounts). Config: `.mcp.design.json`. Screenshot smoke test is A7's first step; result goes in `docs/DESIGN_TOOLING.md`.
- Brave Search MCP: not installed (needs a separate API key; not required).

## Routing in force
| Role | Model | Effort | Where |
|---|---|---|---|
| A0 orchestrator | `claude-fable-5-2` (deviation, see below) | host default | Cursor extension session |
| A7 design lead + landing | `claude-opus-5-5` | high | tmux `tradefolio:design` |
| A1 API research | `claude-sonnet-5-5` | medium | tmux `tradefolio:engineering` |
| A3 quant / A6 QA | Codex, strongest verified | high | tmux, after data exists |

### Deviations from V4, recorded honestly
1. **A0 is not Sonnet and is not inside tmux.** The founder started this session in the Cursor extension on `claude-fable-5-2`. A0 cannot change its own model or host. Workers do run in named tmux windows. To move A0 into tmux on Sonnet, run `claude --model sonnet --effort medium` in `tradefolio:orchestrator` and paste V4 §13.6; `STATUS.md` and `TASKS.md` carry the state.
2. An earlier Codex session id (`01a25ea9-…`) appears in the `tradefolio:orchestrator` scrollback from the Codex install. No Codex CLI process was running at kickoff and the directory held only the spec, so this was treated as a fresh start.

## Codex dispatch mode (founder instruction, 2026-12-10 07:35 UTC)
The founder wants to watch the native interactive Codex CLI in `tradefolio:quant-qa`, not raw `codex exec` output.

- **T-A3-01 (running) was launched headless:** `codex exec --ignore-user-config -m gpt-6.2-sol -c model_reasoning_effort=high -c sandbox_workspace_write.network_access=true --approve-for-me`. Verified from the process table (pid 90860). It is left to finish undisturbed. Its Codex session id is `01a25ed9-415f-7ad1-be36-5f4286b31a94`, so its context can be reopened interactively with `codex resume`.
- **Why headless was used:** `--ignore-user-config` exists only on `codex exec` in CLI 0.175.0. Interactive `codex` always loads `~/.codex/config.toml`, which sets `openai_base_url` to the local Ollama proxy and `model = gpt-5.6-luna`.
- **From the next Codex task on: interactive**, launched in the tmux window as `codex --no-alt-screen --approve-for-me -m <model> -c model_reasoning_effort=high -c sandbox_workspace_write.network_access=true "<task prompt>"`. `--no-alt-screen` keeps scrollback so the supervisor's logs still work; `--approve-for-me` routes approval prompts through Codex's automatic reviewer inside the workspace-write sandbox, and the founder can still intervene in the pane.
- **Open point, to be settled by a smoke test when a session slot is free (not run now, to respect the cap of three):** whether a per-launch `-c openai_base_url=…` override lets interactive Codex reach `gpt-6.2-sol` on the ChatGPT login. If it does not, the choices are (a) interactive on the founder's existing config (`gpt-5.6-luna` through the Ollama proxy), or (b) headless `gpt-6.2-sol` as now. A0 will not edit `~/.codex/config.toml`; the founder decides (F1).
- Codex's sandbox cannot write repository metadata from a worktree, so Codex writes files and A0 commits them on the task branch. This holds in both modes.

**Founder decision, 2026-12-10 07:41 UTC:** "use codex via codex cli not via ollama". All Codex work runs on the ChatGPT login. The Ollama-proxied path (`gpt-5.6-luna`) is not used. T-A3-01 already complies (`--ignore-user-config`, provider `openai`, `gpt-6.2-sol`). For interactive sessions A0 will test `-c openai_base_url=…` as a per-launch override when a slot is free; the built-in default is not stated in OpenAI's config reference, so this is unverified until tested.
