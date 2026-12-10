#!/usr/bin/env python3
"""Post-blind comparison: my SOL validation trades vs Codex's validation event log.

Usage: python3 -B qa/reference/compare_codex_sol.py [--asset sol|btc|eth]
Reads only the derived event log (no raw prices are written out).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sol_reproduction as R  # noqa: E402

QUANT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "quant"))
ASSETS = {"sol": "aggregate", "btc": "bitcoin/aggregate", "eth": "ethereum/aggregate"}

MAP = {"SL": "SL", "SL_OPEN": "SL", "SL_TIE": "SL", "TP": "TP", "TP_OPEN": "TP", "TP_TIE": "TP",
       "TIMEOUT": "TIMEOUT", "GAP": "GAP"}


def codex_nonoverlapping(attempts):
    out, nxt = [], None
    for a in sorted(attempts, key=lambda a: a["decisionTs"]):
        if nxt is not None and a["decisionTs"] < nxt:
            continue
        out.append(a)
        nxt = max(a["decisionTs"] + R.RESERVE * R.HOUR, a.get("exitTs") or 0)
    return out


def compare(mine, theirs, label):
    m = {t["decision"]: t for t in mine}
    c = {a["decisionTs"]: a for a in theirs}
    only_m = sorted(set(m) - set(c))
    only_c = sorted(set(c) - set(m))
    worst = 0.0
    reason_diff = []
    for k in sorted(set(m) & set(c)):
        if MAP.get(m[k]["outcome"], m[k]["outcome"]) != c[k]["exitReason"]:
            reason_diff.append((R.iso(k), m[k]["outcome"], c[k]["exitReason"]))
        if "net" in m[k]:
            a, b = m[k]["net"], c[k]["netReturn"]
            worst = max(worst, abs(a - b) / max(abs(a), abs(b), 1e-300))
    mean_m = sum(t["net"] for t in mine if "net" in t) / len(mine)
    mean_c = sum(a["netReturn"] for a in theirs) / len(theirs)
    print("%s: mine %d, codex %d, only-mine %s, only-codex %s, exit-reason diffs %s, "
          "max rel diff in net return %.3g, mean bp %.10f vs %.10f"
          % (label, len(mine), len(theirs), [R.iso(x) for x in only_m], [R.iso(x) for x in only_c],
             reason_diff, worst, mean_m * 1e4, mean_c * 1e4))
    return not only_m and not only_c and not reason_diff and worst < 1e-9


def random_control_codex_choices(val, w, trades, cost, schedules=999, seed=341201):
    """My re-implementation of the two choices the protocol leaves open, as Codex made them:
    open exits do not count the exit bar as held, and both the slot sample and the holding
    permutation use a forward partial Fisher-Yates on one mulberry32 stream."""
    closed = [t for t in trades if t["outcome"] in R.CLOSED]
    holds = [max(1, t["held"] - (1 if t["outcome"] in ("SL_OPEN", "TP_OPEN", "GAP") else 0)) for t in closed]
    slots = R.capacity(val, w)
    rnd = R.mulberry32(seed)

    def sample(vals, k):
        c = list(vals)
        for a in range(k):
            b = a + int(rnd() * (len(c) - a))
            c[a], c[b] = c[b], c[a]
        return c[:k]
    f, s, l = cost
    total = 0.0
    for _ in range(schedules):
        starts = sorted(sample(slots, len(closed)))
        hs = sample(holds, len(holds))
        for i, h in zip(starts, hs):
            e = i + 2
            total += R.net_return(val.bars[e][0] * (1 + s + l), val.bars[e + h - 1][3], cost)
    return {"exposure_hours": sum(holds), "point": total / (schedules * len(closed))}


def compare_train(raw, path):
    """All 8 rules x 3 folds x 4 scenarios against Codex's closed non-overlapping train trades."""
    ev = json.load(open(path))
    splits = {"train_%d" % (k + 1): R.Split(*R.SPLITS[k], raw) for k in range(3)}
    cost = {"base": (R.COSTS["base"], "STOP_FIRST"), "2x": (R.COSTS["2x"], "STOP_FIRST"),
            "3x": (R.COSTS["3x"], "STOP_FIRST"), "target_first": (R.COSTS["base"], "TARGET_FIRST")}
    bad = 0
    worst = 0.0
    for cell in ev:
        kind, w, sl, tp = R.RULES[cell["rule"]]
        c, tie = cost[cell["scenario"]["id"]]
        mine = [t for t in R.run(splits[cell["fold"]], kind, w, sl, tp, c, tie) if t["outcome"] in R.CLOSED]
        m = {t["decision"]: t for t in mine}
        th = {a["decisionTs"]: a for a in cell["trades"]}
        if set(m) != set(th):
            bad += 1
            print("SET DIFF", cell["rule"], cell["fold"], cell["scenario"]["id"], len(m), len(th))
            continue
        for k in m:
            if MAP[m[k]["outcome"]] != th[k]["exitReason"]:
                bad += 1
                print("REASON DIFF", cell["rule"], cell["fold"], R.iso(k), m[k]["outcome"], th[k]["exitReason"])
            a, b = m[k]["net"], th[k]["netReturn"]
            worst = max(worst, abs(a - b) / max(abs(a), abs(b), 1e-300))
    print("train: %d cells, %d trades, mismatching cells/trades %d, max rel diff in net return %.3g"
          % (len(ev), sum(len(c["trades"]) for c in ev), bad, worst))
    return bad == 0 and worst < 1e-9


def main():
    asset = sys.argv[sys.argv.index("--asset") + 1] if "--asset" in sys.argv else "sol"
    edir = os.path.join(QUANT, "data", "cache", "a3", "eval", asset)
    path = os.path.join(edir, "validation-events.json")
    ev = json.load(open(path))
    selected = json.load(open(os.path.join(edir, "validation.json")))["selected"]
    selected = selected if isinstance(selected, str) else selected.get("id", selected.get("rule"))
    raw, _ = R.load_agg(os.path.join(QUANT, "data", "raw", "a3", ASSETS[asset]))
    val = R.Split(*R.SPLITS[3], raw)
    print("asset %s, Codex selected %s" % (asset, selected))
    kind, w, sl, tp = R.RULES[selected]
    ok = True
    scen = [("base", R.COSTS["base"], "STOP_FIRST"), ("2x", R.COSTS["2x"], "STOP_FIRST"),
            ("3x", R.COSTS["3x"], "STOP_FIRST"), ("target_first", R.COSTS["base"], "TARGET_FIRST")]
    for idx, (name, cost, tie) in enumerate(scen):
        theirs = codex_nonoverlapping(ev["candidate"][idx]["attempts"])
        ok &= compare(R.run(val, kind, w, sl, tp, cost, tie), theirs, "candidate " + name)
    tr = ev["trend"]
    tr_att = tr[0]["attempts"] if isinstance(tr, list) else tr["attempts"]
    ok &= compare(R.run(val, "T", 168, sl, tp, R.COSTS["base"]), codex_nonoverlapping(tr_att), "trend-only base")
    mine_tr = R.run(val, kind, w, sl, tp, R.COSTS["base"])
    rc = random_control_codex_choices(val, w, mine_tr, R.COSTS["base"])
    blind = R.random_matched(val, w, mine_tr, R.COSTS["base"])
    print("random control: my blind algorithm %.6f bp; with Codex's two choices %.15f (exposure %d h)"
          % (blind["mean_of_schedule_means_bp"], rc["point"], rc["exposure_hours"]))
    ok &= compare_train(raw, os.path.join(edir, "train-events.json"))
    print("ALL MATCH" if ok else "DIFFERENCES FOUND")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
