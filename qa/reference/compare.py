#!/usr/bin/env python3
"""Run the independent Python reference on every input in fixtures/engine/*.json and
compare with the engine's recorded outputs: integers exactly, floats to 1e-12 relative.

Usage: python3 -B qa/reference/compare.py [--verbose]
Exit 0 when everything matches, 1 when any mismatch is listed.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import engine_ref as E  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
FIX = os.path.join(ROOT, "fixtures", "engine")
REL = 1e-12


def close_enough(a, b):
    if a == b:
        return True
    if not (math.isfinite(a) and math.isfinite(b)):
        return False
    return abs(a - b) <= REL * max(abs(a), abs(b))


def diff(exp, got, path, out, ledger=False):
    """Append (path, expected, got, kind) for every mismatch."""
    if isinstance(exp, dict) and isinstance(got, dict):
        for k in sorted(set(exp) | set(got)):
            if k not in got:
                out.append((path + "." + k, exp[k], "<missing>", "missing key"))
            elif k not in exp:
                out.append((path + "." + k, "<absent>", got[k], "extra key"))
            else:
                diff(exp[k], got[k], path + "." + k, out, ledger)
        return
    if isinstance(exp, list) and isinstance(got, list):
        if len(exp) != len(got):
            out.append((path, "len %d" % len(exp), "len %d" % len(got), "length"))
        for i, (a, b) in enumerate(zip(exp, got)):
            diff(a, b, "%s[%d]" % (path, i), out, ledger)
        return
    if isinstance(exp, bool) or isinstance(got, bool) or exp is None or got is None or isinstance(exp, str):
        if exp != got or type(exp) != type(got):
            out.append((path, exp, got, "value"))
        return
    if isinstance(exp, (int, float)) and isinstance(got, (int, float)):
        if isinstance(exp, int) and isinstance(got, int):
            if exp != got:
                out.append((path, exp, got, "integer"))
            return
        if ledger:
            out.append((path, exp, got, "ledger value not an integer"))
            return
        if not close_enough(float(exp), float(got)):
            out.append((path, exp, got, "float > 1e-12 rel"))
        return
    out.append((path, exp, got, "type"))


# --------------------------------------------------------------------------- runners

def run_indicators(fx):
    i = fx["input"]
    bars, iv = i["bars"], i.get("intervalSeconds", 3600)
    pw, vw, rw = i["priceWindow"], i["volatilityWindow"], i["rankWindow"]
    return {
        "sma": E.sma(bars, pw, iv), "ema": E.ema(bars, pw, iv), "rsi": E.rsi(bars, pw, iv),
        "trueRange": E.true_range(bars, iv), "atr": E.atr(bars, pw, iv),
        "highestHigh": E.highest_high(bars, pw, iv), "lowestLow": E.lowest_low(bars, pw, iv),
        "realizedVolatility": E.realized_volatility(bars, vw, iv),
        "percentRankClose": E.percent_rank(bars, rw, "c", iv),
        "percentRankVolume": E.percent_rank(bars, rw, "v", iv),
    }


def run_execution_case(i):
    return E.simulate_trade(i["decisionBar"], i.get("bars", []), i["spec"], i["costs"], qty=i.get("qty", 1),
                            same_bar_rule=i.get("sameBarRule", "STOP_FIRST"),
                            entry_delay_bars=i.get("entryDelayBars", 1),
                            interval=i.get("intervalSeconds", 3600), manual_close_ts=i.get("manualCloseTs"))


def run_ledger_case(i):
    L = E.Ledger(i["startingCashMicroUsd"])
    order = E.PaperOrder(L, i["request"], i["costs"], i["decisionBar"])
    evs = order.place()
    out = {"afterPlacement": {"events": evs, "ledger": L.snapshot(), "status": order.status}, "afterBars": []}
    mark = None
    for k, bar in enumerate(i["bars"]):
        if i.get("manualRequestBeforeIndex") == k:
            order.request_manual_close(bar["openTs"])
        evs = order.apply(order.step(bar))
        if E.bar_usable(bar):
            mark = bar["c"]
        out["afterBars"].append({"status": order.status, "events": evs, "ledger": L.snapshot(),
                                 "equityMicroUsd": order.equity(mark)})
    out["terminal"] = order.terminal
    return out


def run_statistics(fx):
    i = fx["input"]
    bo, so, st = i["bootstrapOptions"], i["sparseOptions"], i["statsOptions"]
    rng = E.Mulberry32(bo["seed"])

    def cbb(o):
        return E.circular_block_bootstrap(i["alignedSeries"], o["blockLength"], o["seed"], o["replicates"],
                                          o["confidenceLevel"])
    return {
        "picked": E.pack_reservations(i["decisions"], i["reserveBars"], i["intervalSeconds"]),
        "summary": E.summarize_outcomes(i["outcomes"], st.get("reserveBars"), st.get("intervalSeconds", 3600)),
        "randomWords": [rng.next_word() for _ in range(8)],
        "quantile": E.quantile(sorted(i["numbers"]), i["probability"]),
        "circular": cbb(bo),
        "sparse": cbb(so),
        "moving": E.moving_block_bootstrap(i["numbers"], bo["blockLength"], bo["seed"], bo["replicates"],
                                           bo["confidenceLevel"]),
    }


def main():
    verbose = "--verbose" in sys.argv
    rows = []  # (file, case, n_leaf_checks, mismatches)
    files = sorted(f for f in os.listdir(FIX) if f.endswith(".json"))
    for fname in files:
        fx = json.load(open(os.path.join(FIX, fname)))
        name = fname[:-5]
        if name == "indicators":
            outs = [(k, fx["output"][k], run_indicators(fx)[k], False) for k in fx["output"]]
        elif name == "statistics":
            got = run_statistics(fx)
            outs = [(k, fx["output"][k], got.get(k), False) for k in fx["output"]]
        elif name == "execution":
            outs = [(c["name"], c["output"], run_execution_case(c["input"]), False) for c in fx["cases"]]
        elif name == "ledger":
            outs = [(c["name"], c["output"], run_ledger_case(c["input"]), True) for c in fx["cases"]]
        else:
            print("UNKNOWN FIXTURE FILE %s (not compared)" % fname)
            rows.append((fname, "*", 0, [("", "", "", "unknown fixture")]))
            continue
        for case, exp, got, ledger in outs:
            mm = []
            diff(exp, got, case, mm, ledger)
            rows.append((fname, case, mm))
    total = sum(len(r[-1]) for r in rows)
    for fname, case, mm in rows:
        status = "match" if not mm else "MISMATCH (%d)" % len(mm)
        print("%-16s %-45s %s" % (fname, case, status))
        if mm or verbose:
            for path, e, g, kind in mm:
                print("    %s: expected %r, reference %r [%s]" % (path, e, g, kind))
    print("\n%d cases, %d mismatching leaves" % (len(rows), total))
    return 0 if total == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
