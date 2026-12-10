#!/usr/bin/env bash
# Read-only dashboard for the tradefolio tmux session. Developer tooling, not part of the product.
# Runs no model, writes nothing, sends no keys. It only reads tmux panes, git state and the ledger.
# Usage: scripts/monitor.sh [refresh_seconds]   (default 10)

set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SESSION="tradefolio"
REFRESH="${1:-10}"
DEADLINE="2026-12-15 23:59:00"
FREEZE="2026-12-15 11:59:00"
T0="2026-12-10 06:48:00"
WORKERS="design engineering quant-qa"

epoch() { date -j -u -f "%Y-%m-%d %H:%M:%S" "$1" +%s 2>/dev/null; }
span()  { local s=$1; [ "$s" -lt 0 ] && { printf "PASSED"; return; }; printf "%dd %02dh %02dm" $((s/86400)) $((s%86400/3600)) $((s%3600/60)); }
rule()  { printf '%s\n' "────────────────────────────────────────────────────────────────────────────────────────"; }

while true; do
  now=$(date -u +%s)
  cols=$(tput cols 2>/dev/null || echo 120)
  clear
  printf "tradefolio.fi monitor   %s UTC   (%s IST)   refresh %ss   Ctrl-b w: pick a window\n" \
    "$(date -u '+%Y-%m-%d %H:%M:%S')" "$(TZ=Asia/Kolkata date '+%H:%M')" "$REFRESH"
  printf "elapsed %s   to freeze %s   to deadline %s\n" \
    "$(span $((now - $(epoch "$T0"))))" "$(span $(( $(epoch "$FREEZE") - now )))" "$(span $(( $(epoch "$DEADLINE") - now )))"
  rule

  echo "WINDOWS (model sessions = windows running claude or codex; cap is 3 including A0)"
  active=0
  while IFS='|' read -r idx name cmd pid path; do
    kind="idle"
    case "$cmd" in
      claude*|codex*) kind="MODEL"; active=$((active+1));;
      zsh|bash|-zsh) kind="idle shell";;
      *) kind="$cmd";;
    esac
    printf "  %s:%-13s %-11s pid=%-6s %s\n" "$idx" "$name" "$kind" "$pid" "${path#$ROOT/}"
  done < <(tmux list-panes -s -t "$SESSION" -F '#{window_index}|#{window_name}|#{pane_current_command}|#{pane_pid}|#{pane_current_path}' 2>/dev/null)
  printf "  worker model sessions in tmux: %s   (+1 for A0 orchestrator, which runs in the Cursor extension)\n" "$active"
  rule

  echo "TASKS (from TASKS.md, single writer A0)"
  grep -E '^\| T-' "$ROOT/TASKS.md" 2>/dev/null | awk -F'|' '{gsub(/^ +| +$/,"",$2); gsub(/^ +| +$/,"",$4); gsub(/^ +| +$/,"",$5); gsub(/^ +| +$/,"",$8); printf "  %-8s %-52.52s %-26.26s %s\n", $2, $4, $5, $8}' | cut -c1-"$cols"
  rule

  echo "WORKTREES"
  git -C "$ROOT" worktree list 2>/dev/null | while read -r path sha branch; do
    dirty=$(git -C "$path" status --short 2>/dev/null | wc -l | tr -d ' ')
    last=$(git -C "$path" log -1 --format='%h %cr · %s' 2>/dev/null | cut -c1-70)
    printf "  %-22s %-16s uncommitted=%-3s %s\n" "${path#$ROOT/}" "$branch" "$dirty" "$last"
  done | sed "s|$ROOT|main checkout|"
  printf "  handoffs: "
  found=$(ls "$ROOT"/docs/handoffs/*.md "$ROOT"/.worktrees/*/docs/handoffs/*.md 2>/dev/null | sed "s|$ROOT/||" | tr '\n' ' ')
  echo "${found:-none yet}"
  rule

  for w in $WORKERS; do
    if tmux list-panes -t "$SESSION:$w" >/dev/null 2>&1; then
      echo "LIVE TAIL  $SESSION:$w"
      tmux capture-pane -p -t "$SESSION:$w" 2>/dev/null | grep -v '^[[:space:]]*$' | grep -vE '^[─━]+$' | tail -7 | cut -c1-"$cols" | sed 's/^/  /'
      rule
    fi
  done

  sleep "$REFRESH"
done
