#!/usr/bin/env python3
"""Blind sensitivity of the SOL selection and validation result to plausible alternative
readings of the protocol. Written before seeing any other implementation's numbers, so
that differences found later can be explained without retuning.

Usage: python3 -B qa/reference/sol_sensitivity.py
"""
import json
import os
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sol_reproduction as R  # noqa: E402

ORIG_VALID = R.valid_bar
ORIG_FIRST = R.Split.first_decision


def select_and_validate(raw, cost=R.COSTS["base"], tie="STOP_FIRST"):
    splits = [R.Split(n, s, e, f, raw) for n, s, e, f in R.SPLITS]
    rank = []
    for rid in sorted(R.RULES):
        kind, w, sl, tp = R.RULES[rid]
        per = [R.summarize(R.run(sp, kind, w, sl, tp, cost, tie)) for sp in splits[:3]]
        if all(p["closed"] >= R.MIN_EPOCH_TRADES for p in per):
            rank.append((-statistics.median(p["mean_net_bp"] for p in per), rid,
                         [p["closed"] for p in per]))
    rank.sort()
    if not rank:
        return {"winner": None}
    win = rank[0][1]
    kind, w, sl, tp = R.RULES[win]
    v = R.summarize(R.run(splits[3], kind, w, sl, tp, cost, tie))
    return {
        "winner": win,
        "top3": [(r, round(-m, 3)) for m, r, _ in rank[:3]],
        "qualifying": len(rank),
        "val_closed": v["closed"],
        "val_mean_net_bp": round(v["mean_net_bp"], 4),
        "val_mix": v["outcomes"],
    }


def main():
    raw, _ = R.load_agg(R.DEFAULT_RAW)
    out = {}
    out["protocol"] = select_and_validate(raw)
    out["target_first_everywhere"] = select_and_validate(raw, tie="TARGET_FIRST")

    R.ENTRY_OFFSET = 1
    out["entry_at_open_of_c+1h_bar"] = select_and_validate(raw)
    R.ENTRY_OFFSET = 2

    R.BLOCK_ON_CANCEL = False
    out["cancelled_entry_does_not_block"] = select_and_validate(raw)
    R.BLOCK_ON_CANCEL = True

    R.valid_bar = lambda b: b is not None
    out["flat_bars_treated_valid"] = select_and_validate(raw)
    R.valid_bar = ORIG_VALID

    R.Split.first_decision = lambda self, w: max(w, 25)
    out["epoch1_also_25h_embargo"] = select_and_validate(raw)
    R.Split.first_decision = ORIG_FIRST

    out["full_10bp_spread_each_side_60bp_rt"] = select_and_validate(raw, cost=(0.0010, 0.0010, 0.0010))

    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
