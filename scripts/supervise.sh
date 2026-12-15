#!/usr/bin/env bash
# Supervisor for the tradefolio tmux session. Developer tooling, not part of the product.
# Read-only towards workers: it never sends keys, never starts or stops a model, never touches git.
# Every cycle it:
#   1. appends new pane output of each worker window to logs/<window>.log, timestamped and redacted;
#   2. classifies each worker (BUSY / WAITING-BG / IDLE / NEEDS-APPROVAL / LIMIT / STALLED / NO-MODEL);
#   3. records state changes, new handoffs, failed-command markers and cap breaches in logs/events.log.
# Lines starting with "ALERT" in events.log are what wakes the orchestrator (A0), who reviews and dispatches.
# Usage: scripts/supervise.sh [cycle_seconds]   (default 20).  Bash 3.2 compatible.

set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SESSION="tradefolio"
CYCLE="${1:-20}"
WORKERS="design engineering backend wallet ux-review quant-qa interim-qa"
CAP=5                # ACTIVE model sessions including A0 (a finished session idle at its prompt is not active, V4 §4B)
STALL_SECS=900        # busy with no new output for this long
IDLE_SECS=180         # model sitting at an empty prompt for this long
LOGS="$ROOT/logs"; STATE="$LOGS/.state"
mkdir -p "$STATE"
EVENTS="$LOGS/events.log"; STATUSF="$LOGS/supervisor.status"

ts()  { date -u '+%Y-%m-%dT%H:%M:%SZ'; }
event() { printf '%s %s\n' "$(ts)" "$*" | tee -a "$EVENTS"; }

redact() {
  sed -E \
    -e 's/CG-[A-Za-z0-9]{8,}/CG-[REDACTED]/g' \
    -e 's/([Xx]-[Cc][Gg]-[A-Za-z]+-[Aa][Pp][Ii]-[Kk][Ee][Yy]["'"'"':= ]+)[^ "'"'"']+/\1[REDACTED]/g' \
    -e 's/sk-[A-Za-z0-9_-]{16,}/[REDACTED-KEY]/g' \
    -e 's/gh[pousr]_[A-Za-z0-9]{20,}/[REDACTED-TOKEN]/g' \
    -e 's/([Bb]earer )[A-Za-z0-9._-]{16,}/\1[REDACTED]/g' \
    -e 's/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}/[REDACTED-JWT]/g' \
    -e 's/(([A-Z_]*(API_KEY|TOKEN|SECRET|PASSWORD|PRIVATE_KEY)[A-Z_]*)=)[^ ]+/\1[REDACTED]/g'
}

# Drop TUI chrome so the log holds content, not spinners and borders.
content_only() {
  grep -v '^[[:space:]]*$' \
  | grep -vE '^[[:space:]]*[─━═│╭╮╰╯┌┐└┘├┤]+[[:space:]]*$' \
  | grep -vE 'esc to interrupt|shift\+tab to cycle|Tip: |^[[:space:]]*❯[[:space:]]*$|focus-events|↓ to manage' \
  | grep -vE '\([0-9]+(m [0-9]+)?s · '
}

setstate() { # window newstate detail
  local w=$1 new=$2 detail=${3:-} old=""
  [ -f "$STATE/$w.state" ] && old=$(cat "$STATE/$w.state")
  if [ "$new" != "$old" ]; then
    echo "$new" > "$STATE/$w.state"; date +%s > "$STATE/$w.since"
    case "$new" in
      NEEDS-APPROVAL|LIMIT|STALLED|EXITED) event "ALERT $w $new $detail";;
      *) event "state $w ${old:-none} -> $new $detail";;
    esac
  fi
}

event "supervisor started cycle=${CYCLE}s cap=$CAP"
while true; do
  now=$(date +%s); models=0
  : > "$STATUSF.tmp"
  for w in $WORKERS; do
    tmux list-panes -t "$SESSION:$w" >/dev/null 2>&1 || { echo "$w ABSENT 0 0" >> "$STATUSF.tmp"; continue; }
    cmd=$(tmux list-panes -t "$SESSION:$w" -F '#{pane_active} #{pane_current_command}' | awk '$1==1{print $2}')
    tty=$(tmux list-panes -t "$SESSION:$w" -F '#{pane_active} #{pane_tty}' | awk '$1==1{print $2}')   # the active pane = the worker A0 dispatched last
    # a model may run under a wrapper script: look at every process on the pane's terminal
    m=$(ps -t "${tty#/dev/}" -o comm= 2>/dev/null | grep -oE 'codex|claude' | head -1); [ -n "$m" ] && cmd="$m"
    visible=$(tmux capture-pane -p -t "$SESSION:$w" 2>/dev/null)

    # 1. persistent log: lines not seen in the previous snapshot
    tmux capture-pane -p -J -S -300 -t "$SESSION:$w" 2>/dev/null | content_only | redact > "$STATE/$w.cur"
    touch "$STATE/$w.prev"
    grep -Fxv -f "$STATE/$w.prev" "$STATE/$w.cur" > "$STATE/$w.new" 2>/dev/null
    if [ -s "$STATE/$w.new" ]; then
      stamp=$(ts); sed "s/^/$stamp  /" "$STATE/$w.new" >> "$LOGS/$w.log"
      echo "$now" > "$STATE/$w.last"
      fails=$(grep -cE 'exit code [1-9]|exit=[1-9]|Traceback \(most recent|BUILD FAILED|FAILURE:' "$STATE/$w.new")
      if [ "$fails" -gt 0 ]; then
        tot=$(( $(cat "$STATE/$w.fails" 2>/dev/null || echo 0) + fails )); echo "$tot" > "$STATE/$w.fails"
        event "fail-marker $w +$fails (total $tot): $(grep -m1 -E 'exit code [1-9]|exit=[1-9]|Traceback|BUILD FAILED|FAILURE:' "$STATE/$w.new" | cut -c1-110)"
      fi
    fi
    mv "$STATE/$w.cur" "$STATE/$w.prev"
    last=$(cat "$STATE/$w.last" 2>/dev/null || echo "$now"); quiet=$((now - last))

    # 2. classify
    case "$cmd" in
      claude*|codex*)
        tailv=$(printf '%s\n' "$visible" | grep -v '^[[:space:]]*$' | tail -25)
        if printf '%s\n' "$tailv" | grep -qiE '(hit|reached) your (usage |rate |session |weekly )?limit|usage limit reached|(5-hour|weekly|session) limit reached|limit will reset|limit resets (at|in)|out of extra usage'; then
          setstate "$w" LIMIT "$(printf '%s\n' "$tailv" | grep -iE -m1 'limit' | cut -c1-100)"
        elif printf '%s\n' "$tailv" | grep -qE 'Do you want to|❯ 1\. Yes|Allow this|requires approval|\(y/N\)|\[y/n\]'; then
          setstate "$w" NEEDS-APPROVAL "permission or confirmation prompt on screen"
        elif printf '%s\n' "$visible" | grep -qiE 'esc to interrupt|press esc to|ctrl ?\+ ?c to (interrupt|stop)' || { case "$cmd" in codex*) true;; *) false;; esac && ! printf '%s\n' "$tailv" | grep -qE '^[[:space:]]*[❯›]'; }; then
          if [ "$quiet" -gt "$STALL_SECS" ]; then setstate "$w" STALLED "busy, no new output for ${quiet}s"; else setstate "$w" BUSY; fi
        elif printf '%s\n' "$tailv" | grep -qE '[0-9]+ (shell|shells|monitor|monitors)'; then
          setstate "$w" WAITING-BG "at prompt, own background jobs still running"
        else
          setstate "$w" IDLE
          since=$(cat "$STATE/$w.since" 2>/dev/null || echo "$now")
          if [ $((now - since)) -gt "$IDLE_SECS" ] && [ ! -f "$STATE/$w.idle-alerted" ]; then
            event "ALERT $w IDLE at prompt for $((now - since))s: turn ended, review or dispatch next task"; touch "$STATE/$w.idle-alerted"
          fi
        fi
        [ "$(cat "$STATE/$w.state" 2>/dev/null)" != IDLE ] && rm -f "$STATE/$w.idle-alerted"
        case "$(cat "$STATE/$w.state" 2>/dev/null)" in IDLE) :;; *) models=$((models+1));; esac
        echo model > "$STATE/$w.kind";;
      *)
        if [ "$(cat "$STATE/$w.kind" 2>/dev/null)" = model ]; then setstate "$w" EXITED "model process ended, window is a shell"; echo shell > "$STATE/$w.kind"
        else echo NO-MODEL > "$STATE/$w.state"; fi;;
    esac
    echo "$w $(cat "$STATE/$w.state" 2>/dev/null || echo unknown) $quiet $(cat "$STATE/$w.fails" 2>/dev/null || echo 0)" >> "$STATUSF.tmp"
  done

  # 3. handoffs and concurrency cap
  for h in "$ROOT"/docs/handoffs/*.md "$ROOT"/.worktrees/*/docs/handoffs/*.md; do
    [ -f "$h" ] || continue
    case "$h" in "$ROOT"/.worktrees/*) [ -f "$ROOT/docs/handoffs/$(basename "$h")" ] && continue ;; esac   # already merged to main
    key=$(echo "$h" | sed "s|$ROOT/||; s|/|__|g")
    [ -f "$STATE/handoff.$key" ] || { touch "$STATE/handoff.$key"; event "ALERT handoff ${h#$ROOT/}"; }
  done
  total=$((models + 1))
  if [ "$total" -gt "$CAP" ]; then
    [ -f "$STATE/cap-alerted" ] || { event "ALERT cap model sessions=$total exceeds cap=$CAP"; touch "$STATE/cap-alerted"; }
  else rm -f "$STATE/cap-alerted"; fi
  echo "models $total $CAP $(ts)" >> "$STATUSF.tmp"
  mv "$STATUSF.tmp" "$STATUSF"
  sleep "$CYCLE"
done
