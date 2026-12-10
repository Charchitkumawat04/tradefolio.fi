#!/usr/bin/env python3
"""Independent, blind reproduction of the SOL train selection and validation result.

Written by A6 (QA) from docs/ADR/0002-data-and-quant.md section 2-3 and
docs/research/QUANT_PROTOCOL.md only, without reading research/, EVALUATION.md,
the T-A3-03 handoff or the engine source. Python 3.9 standard library only.

Usage:
    python3 -B qa/reference/sol_reproduction.py [--raw DIR] [--out FILE] [--trades FILE]

The sealed final period starts at 2025-07-01 00:00 UTC (close stamp). No bar at or
after that close stamp is admitted into memory: pages whose request window starts at
or after the cutoff are never opened, and rows at or after the cutoff in the one
straddling page are dropped while parsing, before they reach the bar map. This is
asserted below.
"""
import argparse
import hashlib
import json
import math
import os
import statistics
import sys
from datetime import datetime, timezone

HOUR = 3600
SEALED_CUTOFF = 1751328000  # 2025-07-01T00:00:00Z, start of the sealed final test

DEFAULT_RAW = os.path.normpath(os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "quant", "data", "raw", "a3", "aggregate"))


def ts(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())


def iso(t):
    return datetime.fromtimestamp(t, tz=timezone.utc).strftime("%Y-%m-%dT%H:%MZ")


# Close-stamp splits, start inclusive, end exclusive (QUANT_PROTOCOL "Chronological splits").
SPLITS = [
    ("train_e1", ts("2020-04-10 05:00"), ts("2021-07-01 00:00"), True),
    ("train_e2", ts("2021-07-01 00:00"), ts("2022-07-01 00:00"), False),
    ("train_e3", ts("2022-07-01 00:00"), ts("2024-01-01 00:00"), False),
    ("validation", ts("2024-01-01 00:00"), ts("2025-07-01 00:00"), False),
]
assert SPLITS[-1][2] == SEALED_CUTOFF

# Costs in fractions: fee per side, half-spread, slippage per side.
COSTS = {
    "base": (0.0010, 0.0005, 0.0010),
    "2x": (0.0020, 0.0010, 0.0020),
    "3x": (0.0030, 0.0015, 0.0030),
}

# Eight predeclared configurations: id -> (kind, W, stop pct, target pct).
RULES = {}
for kind, w in (("B", 24), ("B", 72), ("R", 72), ("R", 168)):
    RULES["%s%d-1" % (kind, w)] = (kind, w, 0.01, 0.015)
    RULES["%s%d-2" % (kind, w)] = (kind, w, 0.02, 0.03)

RESERVE = 26        # next decision admitted from c+26h
ENTRY_OFFSET = 2    # entry at the open of the bar stamped c+2h (protocol); sensitivity only changes it
BLOCK_ON_CANCEL = True  # a cancelled entry still reserves c..c+25h (protocol)
HOLD = 24           # held execution intervals: bars stamped c+2h .. c+25h
MIN_EPOCH_TRADES = 25


# --------------------------------------------------------------------------- data

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def load_agg(raw_dir):
    """Return ({close_ts: (o,h,l,c)}, provenance). First-wins deduplication."""
    calls_path = os.path.join(raw_dir, "calls.jsonl")
    with open(calls_path, "rb") as f:
        calls_bytes = f.read()
    files_read = {"calls.jsonl": hashlib.sha256(calls_bytes).hexdigest()}
    calls = [json.loads(line) for line in calls_bytes.decode("utf-8").splitlines() if line.strip()]
    calls.sort(key=lambda c: c["name"])
    bars = {}
    dup_rows = dup_conflicts = dropped_sealed = 0
    skipped_pages = []
    log_sha_mismatch = []
    for call in calls:
        if call["params"]["from"] >= SEALED_CUTOFF:
            skipped_pages.append(call["name"])  # never opened
            continue
        path = os.path.join(raw_dir, call["name"] + ".json")
        with open(path, "rb") as f:
            body = f.read()
        digest = hashlib.sha256(body).hexdigest()
        files_read[call["name"] + ".json"] = digest
        if digest != call.get("sha256"):
            log_sha_mismatch.append(call["name"])
        for row in json.loads(body):
            if len(row) != 5:
                raise ValueError("bad row width in %s" % call["name"])
            ms = int(row[0])
            if ms % 1000:
                raise ValueError("non-integer second in %s" % call["name"])
            t = ms // 1000
            if t >= SEALED_CUTOFF:
                dropped_sealed += 1
                continue
            if t % HOUR:
                raise ValueError("off-grid timestamp %d" % t)
            vals = tuple(float(x) for x in row[1:])
            if t in bars:
                dup_rows += 1
                if bars[t] != vals:
                    dup_conflicts += 1
                continue
            bars[t] = vals
    # Hard guard: nothing from the sealed final period is held in memory.
    assert bars and max(bars) < SEALED_CUTOFF, "sealed-period bar loaded"
    prov = {
        "files_read_sha256": files_read,
        "pages_not_opened": skipped_pages,
        "calls_log_sha_mismatch": log_sha_mismatch,
        "rows_unique": len(bars),
        "duplicate_rows": dup_rows,
        "duplicate_conflicts": dup_conflicts,
        "rows_at_or_after_cutoff_dropped_on_parse": dropped_sealed,
        "first_close": iso(min(bars)),
        "last_close": iso(max(bars)),
    }
    return bars, prov


def valid_bar(b):
    if b is None:
        return False
    o, h, l, c = b
    if not all(math.isfinite(x) and x > 0 for x in b):
        return False
    if not (l <= o <= h and l <= c <= h):
        return False
    if o == h == l == c:  # flat: quarantined
        return False
    return True


class Split:
    def __init__(self, name, start, end, first, raw):
        self.name, self.start, self.end, self.first = name, start, end, first
        self.n = (end - start) // HOUR
        self.bars = []
        missing = flat = 0
        for k in range(self.n):
            b = raw.get(start + k * HOUR)
            if b is None:
                missing += 1
                self.bars.append(None)
            elif not valid_bar(b):
                flat += 1
                self.bars.append(None)
            else:
                self.bars.append(b)
        self.missing, self.invalid = missing, flat
        # run[k] = number of consecutive valid bars ending at k (within this split only)
        self.run = []
        r = 0
        for b in self.bars:
            r = r + 1 if b is not None else 0
            self.run.append(r)

    def first_decision(self, w):
        return w if self.first else max(w, 25)

    def last_decision(self):
        return self.n - 26

    def window_ok(self, i, w):
        # current bar and W prior bars contiguous and valid inside the split
        return self.run[i] >= w + 1


# --------------------------------------------------------------------------- signals

def make_signal(split, kind, w):
    bars = split.bars

    def breakout(i):
        if not split.window_ok(i, w):
            return False
        hi = max(bars[k][1] for k in range(i - w, i))
        return bars[i][3] > hi

    def reclaim(i):
        if not split.window_ok(i, w):
            return False
        m = math.fsum(bars[k][3] for k in range(i - w, i)) / w
        return bars[i - w][3] < m and bars[i - 1][3] <= m < bars[i][3]

    def trend(i):
        if not split.window_ok(i, w):
            return False
        m = math.fsum(bars[k][3] for k in range(i - w, i)) / w
        return bars[i][3] > m

    return {"B": breakout, "R": reclaim, "T": trend}[kind]


# --------------------------------------------------------------------------- execution

def net_return(buy, ref, cost):
    f, s, l = cost
    sell = ref * (1 - s - l)
    return sell * (1 - f) / (buy * (1 + f)) - 1


def simulate(split, i, sl, tp, cost, tie="STOP_FIRST"):
    """One long trade decided at close index i. Returns dict."""
    f, s, l = cost
    bars = split.bars
    e = i + ENTRY_OFFSET  # bar stamped c+2h, interval [c+1h, c+2h)
    res = {"decision": split.start + i * HOUR, "i": i}
    if bars[e] is None:
        res.update(outcome="CANCELLED", flat_from=i + RESERVE)
        return res
    buy = bars[e][0] * (1 + s + l)
    stop = buy * (1 - sl)
    tgt = buy * (1 + tp)
    last = e + HOLD - 1  # i+25
    for j in range(e, last + 1):
        b = bars[j]
        if b is None:
            k = j + 1
            while k < split.n and bars[k] is None:
                k += 1
            if k >= split.n:
                res.update(outcome="UNRESOLVED", flat_from=split.n)
                return res
            ref = min(bars[k][0], stop)
            res.update(outcome="GAP", exit_j=k, held=k - e + 1, ref=ref,
                       net=net_return(buy, ref, cost), flat_from=k - 1)
            return res
        o, h, lo, c = b
        out = ref = None
        if o <= stop:
            out, ref = "SL_OPEN", o
        elif o >= tgt:
            out, ref = "TP_OPEN", tgt
        else:
            hs, ht = lo <= stop, h >= tgt
            if hs and ht:
                if tie == "STOP_FIRST":
                    out, ref = "SL_TIE", stop
                else:
                    out, ref = "TP_TIE", tgt
            elif hs:
                out, ref = "SL", stop
            elif ht:
                out, ref = "TP", tgt
        if out:
            res.update(outcome=out, exit_j=j, held=j - e + 1, ref=ref,
                       net=net_return(buy, ref, cost), flat_from=j)
            return res
    c = bars[last][3]
    res.update(outcome="TIMEOUT", exit_j=last, held=HOLD, ref=c,
               net=net_return(buy, c, cost), flat_from=last)
    return res


def run(split, kind, w, sl, tp, cost, tie="STOP_FIRST"):
    sig = make_signal(split, kind, w)
    trades = []
    nxt = split.first_decision(w)
    for i in range(split.first_decision(w), split.last_decision() + 1):
        if i < nxt or not sig(i):
            continue
        t = simulate(split, i, sl, tp, cost, tie)
        trades.append(t)
        nxt = max(i + RESERVE, t["flat_from"]) if BLOCK_ON_CANCEL or t["outcome"] != "CANCELLED" else i + 1
    return trades


CLOSED = {"SL_OPEN", "TP_OPEN", "SL_TIE", "TP_TIE", "SL", "TP", "TIMEOUT", "GAP"}


def summarize(trades):
    closed = [t for t in trades if t["outcome"] in CLOSED]
    mix = {}
    for t in trades:
        mix[t["outcome"]] = mix.get(t["outcome"], 0) + 1
    nets = [t["net"] for t in closed]
    grouped = {
        "TP": sum(mix.get(k, 0) for k in ("TP", "TP_OPEN", "TP_TIE")),
        "SL": sum(mix.get(k, 0) for k in ("SL", "SL_OPEN", "SL_TIE")),
        "TIMEOUT": mix.get("TIMEOUT", 0),
        "GAP": mix.get("GAP", 0),
        "CANCELLED": mix.get("CANCELLED", 0),
        "UNRESOLVED": mix.get("UNRESOLVED", 0),
    }
    pos = math.fsum(x for x in nets if x > 0)
    neg = -math.fsum(x for x in nets if x < 0)
    return {
        "accepted": len(trades),
        "closed": len(closed),
        "mean_net_bp": (math.fsum(nets) / len(nets) * 1e4) if nets else None,
        "median_net_bp": (statistics.median(nets) * 1e4) if nets else None,
        "profit_factor": (pos / neg) if neg > 0 else None,
        "outcomes": grouped,
        "outcomes_detail": dict(sorted(mix.items())),
        "both_barriers_in_one_bar": mix.get("SL_TIE", 0) + mix.get("TP_TIE", 0),
    }


# --------------------------------------------------------------------------- controls

def capacity(split, w):
    """Uninterrupted opportunity grid: window valid and bars c+1h..c+25h valid; greedy 26h packing."""
    slots = []
    nxt = split.first_decision(w)
    for i in range(split.first_decision(w), split.last_decision() + 1):
        if i < nxt or not split.window_ok(i, w):
            continue
        if all(split.bars[k] is not None for k in range(i + 1, i + 26)):
            slots.append(i)
            nxt = i + RESERVE
    return slots


def mulberry32(seed):
    state = seed & 0xFFFFFFFF

    def nxt():
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        t &= 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0
    return nxt


def random_matched(split, w, trades, cost, schedules=999, seed=341201):
    """Matched random-entry control. Own sampling algorithm (protocol leaves it open), so not
    expected to match another implementation bit-for-bit; use as a sanity check."""
    f, s, l = cost
    closed = [t for t in trades if t["outcome"] in CLOSED]
    holds = [max(1, t["held"]) for t in closed]
    slots = capacity(split, w)
    k = len(closed)
    if k == 0 or k > len(slots):
        return {"available": False, "slots": len(slots), "k": k}
    rnd = mulberry32(seed)
    means = []
    for _ in range(schedules):
        pool = list(slots)
        for a in range(k):  # partial Fisher-Yates
            b = a + int(rnd() * (len(pool) - a))
            pool[a], pool[b] = pool[b], pool[a]
        chosen = sorted(pool[:k])
        hs = list(holds)
        for a in range(len(hs) - 1, 0, -1):
            b = int(rnd() * (a + 1))
            hs[a], hs[b] = hs[b], hs[a]
        rets = []
        for i, h in zip(chosen, hs):
            e = i + 2
            buy = split.bars[e][0] * (1 + s + l)
            rets.append(net_return(buy, split.bars[e + h - 1][3], cost))
        means.append(math.fsum(rets) / k)
    return {"available": True, "slots": len(slots), "k": k,
            "mean_of_schedule_means_bp": math.fsum(means) / len(means) * 1e4}


def buy_and_hold(split, cost):
    f, s, l = cost
    a = split.first_decision(168)
    i = a
    while i <= split.n - 3 and (split.bars[i + 2] is None):
        i += 1
    buy = split.bars[i + 2][0] * (1 + s + l)
    j = split.n - 1
    while split.bars[j] is None:
        j -= 1
    return {"entry_close_stamp": iso(split.start + (i + 2) * HOUR),
            "exit_close_stamp": iso(split.start + j * HOUR),
            "net_return_pct": net_return(buy, split.bars[j][3], cost) * 100}


# --------------------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", default=DEFAULT_RAW)
    ap.add_argument("--out", default=None)
    ap.add_argument("--trades", default=None, help="write validation trade list (no prices)")
    args = ap.parse_args()

    raw, prov = load_agg(args.raw)
    splits = [Split(n, s, e, fst, raw) for n, s, e, fst in SPLITS]
    for sp in splits:
        assert sp.start + sp.n * HOUR <= SEALED_CUTOFF

    out = {"provenance": prov, "splits": {}, "capacity_check": {}, "train": {}, "selection": {}}
    for sp in splits:
        out["splits"][sp.name] = {"grid_hours": sp.n, "missing": sp.missing, "invalid_or_flat": sp.invalid}
        out["capacity_check"][sp.name] = {str(w): len(capacity(sp, w)) for w in (24, 72, 168)}

    base = COSTS["base"]
    train = splits[:3]
    ranking = []
    for rid in sorted(RULES):
        kind, w, sl, tp = RULES[rid]
        per = [summarize(run(sp, kind, w, sl, tp, base)) for sp in train]
        out["train"][rid] = {sp.name: p for sp, p in zip(train, per)}
        qualifies = all(p["closed"] >= MIN_EPOCH_TRADES for p in per)
        med = statistics.median([p["mean_net_bp"] for p in per]) if qualifies else None
        out["train"][rid]["qualifies"] = qualifies
        out["train"][rid]["median_epoch_mean_net_bp"] = med
        if qualifies:
            ranking.append((-med, rid))
    ranking.sort()
    out["selection"]["ranking"] = [{"rule": r, "median_epoch_mean_net_bp": -m} for m, r in ranking]
    if not ranking:
        out["selection"]["winner"] = None
        out["selection"]["verdict"] = "Insufficient evidence: no rule qualifies"
    else:
        winner = ranking[0][1]
        out["selection"]["winner"] = winner
        kind, w, sl, tp = RULES[winner]
        val = splits[3]
        vt = run(val, kind, w, sl, tp, base)
        vs = summarize(vt)
        out["validation"] = {"rule": winner, "base_stop_first": vs}
        out["validation"]["target_first"] = summarize(run(val, kind, w, sl, tp, base, "TARGET_FIRST"))
        out["validation"]["cost_2x"] = summarize(run(val, kind, w, sl, tp, COSTS["2x"]))
        out["validation"]["cost_3x"] = summarize(run(val, kind, w, sl, tp, COSTS["3x"]))
        trend = summarize(run(val, "T", 168, sl, tp, base))
        rnd = random_matched(val, w, vt, base)
        out["validation"]["controls"] = {
            "trend_only_168": trend,
            "random_matched_entry": rnd,
            "buy_and_hold": buy_and_hold(val, base),
        }
        m = vs["mean_net_bp"]
        checks = {
            "closed_ge_80": vs["closed"] >= 80,
            "zero_unresolved": vs["outcomes"]["UNRESOLVED"] == 0,
            "mean_net_positive": m is not None and m > 0,
            "beats_trend_only": m is not None and trend["mean_net_bp"] is not None and m > trend["mean_net_bp"],
            "beats_random_matched": (m is not None and rnd.get("available")
                                     and m > rnd["mean_of_schedule_means_bp"]),
        }
        out["validation"]["gate_checks"] = checks
        out["validation"]["passes"] = all(checks.values())
        if args.trades:
            with open(args.trades, "w") as f:
                for t in vt:
                    f.write(json.dumps({
                        "decision_close": iso(t["decision"]),
                        "outcome": t["outcome"],
                        "held_bars": t.get("held"),
                        "net_bp": round(t["net"] * 1e4, 6) if "net" in t else None,
                    }, sort_keys=True) + "\n")

    text = json.dumps(out, indent=1, sort_keys=True)
    if args.out:
        with open(args.out, "w") as f:
            f.write(text + "\n")
    print(text)


if __name__ == "__main__":
    sys.exit(main())
