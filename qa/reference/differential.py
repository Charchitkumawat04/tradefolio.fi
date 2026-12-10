#!/usr/bin/env python3
"""Randomized differential test: the independent Python reference against the real
TypeScript engine (run unmodified through Node's type stripping), on many generated
inputs beyond the 35 fixtures. Same tolerance as compare.py.

Usage: python3 -B qa/reference/differential.py [--n 400] [--seed 7] [--show 3]
Needs Node >= 23 (type stripping). The engine source is copied to a temporary directory and only
its relative import extensions are rewritten (.js -> .ts); packages/engine is not touched.
"""
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compare  # noqa: E402
import engine_ref as E  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
H = 3600


def arg(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


# --------------------------------------------------------------------------- generators

def gen_bars(rng, start_index, count, p0, integer=False, scale=1):
    bars, price = [], p0
    i = start_index
    for _ in range(count):
        if rng.random() < 0.08:
            i += rng.randint(1, 3)  # missing interval(s)
        kind = rng.random()
        o = price * (1 + rng.gauss(0, 0.01) + (rng.choice([-0.06, 0.06]) if rng.random() < 0.08 else 0))
        c = o * (1 + rng.gauss(0, 0.015))
        h = max(o, c) * (1 + abs(rng.gauss(0, 0.012)))
        lo = min(o, c) * (1 - abs(rng.gauss(0, 0.012)))
        vals = [round(x, 2) for x in (o, h, lo, c)]
        if integer:
            vals = [int(round(x * scale)) for x in vals]
        o, h, lo, c = vals
        lo = min(lo, o, c)
        h = max(h, o, c)
        b = {"openTs": i * H, "closeTs": (i + 1) * H, "o": o, "h": h, "l": lo, "c": c,
             "v": None if rng.random() < 0.15 else round(rng.uniform(0, 5), 1), "valid": True}
        if kind < 0.05:
            b.update(o=0, h=0, l=0, c=0, valid=False)
        elif kind < 0.09:
            b.update(o=c, h=c, l=c)
        else:
            price = c / scale if integer else c
        bars.append(b)
        i += 1
    return bars


def gen_costs(rng):
    return {"feeBpsPerSide": rng.choice([0, 5, 10, 30]), "halfSpreadBps": rng.choice([0, 5, 20]),
            "slippageBpsPerSide": rng.choice([0, 10, 25])}


def gen_sim(rng):
    u = 10 ** 6
    dec = {"openTs": 0, "closeTs": H, "o": 99 * u + 500000, "h": 101 * u, "l": 98 * u, "c": 100 * u, "v": None,
           "valid": True}
    long = rng.random() < 0.6
    hz = rng.randint(1, 6)
    if rng.random() < 0.5:
        spec = {"direction": "LONG" if long else "SHORT", "slPct": rng.choice([0.005, 0.01, 0.02, 0.05]),
                "tpPct": rng.choice([0.0075, 0.015, 0.03, 0.06]), "horizonBars": hz}
    else:
        a, b = rng.choice([90, 95, 97, 99]) * u, rng.choice([101, 103, 106, 115]) * u
        spec = {"direction": "LONG" if long else "SHORT", "slPrice": a if long else b,
                "tpPrice": b if long else a, "horizonBars": hz}
    inp = {"decisionBar": dec, "spec": spec, "costs": gen_costs(rng), "bars": gen_bars(rng, 1, rng.randint(0, 10), 100, integer=True, scale=u)}
    if rng.random() < 0.5:
        inp["qty"] = rng.choice([1, 2, 0.5])
    if rng.random() < 0.3:
        inp["sameBarRule"] = "TARGET_FIRST"
    if rng.random() < 0.2 and inp["bars"]:
        inp["manualCloseTs"] = rng.choice(inp["bars"])["openTs"] + rng.choice([0, 1, 1800])
    if rng.random() < 0.15:
        inp["entryDelayBars"] = rng.choice([0, 2])
    return inp


def ref_sim(i):
    return E.simulate_trade(i["decisionBar"], i["bars"], i["spec"], i["costs"], qty=i.get("qty", 1),
                            same_bar_rule=i.get("sameBarRule", "STOP_FIRST"),
                            entry_delay_bars=i.get("entryDelayBars", 1), manual_close_ts=i.get("manualCloseTs"))


def gen_paper(rng):
    usd = 10 ** 6
    dec = {"openTs": 0, "closeTs": H, "o": 99 * usd, "h": 101 * usd, "l": 98 * usd, "c": 100 * usd, "v": None,
           "valid": True}
    long = rng.random() < 0.6
    a, b = rng.choice([90, 95, 97, 99]) * usd, rng.choice([101, 103, 106, 115]) * usd
    req = {"id": "x", "notionalMicroUsd": rng.choice([101 * usd, 50 * usd, 123456789, 7 * usd + 3]), "leverage": 1,
           "direction": "LONG" if long else "SHORT", "slPrice": a if long else b, "tpPrice": b if long else a,
           "horizonBars": rng.randint(1, 5)}
    bars = gen_bars(rng, 2, rng.randint(1, 8), 100, integer=True, scale=usd)
    if rng.random() < 0.15 and bars:
        bars.insert(rng.randint(1, len(bars)), dict(bars[rng.randint(0, len(bars) - 1)]))
        bars.sort(key=lambda x: x["openTs"])
    return {"startingCashMicroUsd": 200 * usd, "decisionBar": dec, "request": req,
            "costs": gen_costs(rng), "bars": bars,
            "manualRequestBeforeIndex": rng.randint(1, len(bars)) if rng.random() < 0.3 else None}


def ref_paper(i):
    L = E.Ledger(i["startingCashMicroUsd"])
    order = E.PaperOrder(L, i["request"], i["costs"], i["decisionBar"])
    out = {"afterPlacement": {"events": order.place(), "ledger": L.snapshot(), "status": order.status},
           "afterBars": []}
    mark = i["decisionBar"]["c"]
    for k, bar in enumerate(i["bars"]):
        if i.get("manualRequestBeforeIndex") == k and order.status == "OPEN":
            order.request_manual_close(bar["openTs"])
        evs = order.apply(order.step(bar))
        if E.bar_usable(bar):
            mark = bar["c"]
        out["afterBars"].append({"status": order.status, "events": evs, "ledger": L.snapshot(),
                                 "equityMicroUsd": order.equity(mark)})
    out["terminal"] = order.terminal
    return out


def gen_summary(rng):
    outs, t = [], 0
    for _ in range(rng.randint(0, 12)):
        t += rng.randint(1, 4) * H
        while True:
            try:
                o = ref_sim(gen_sim(rng))
                break
            except ValueError:
                continue
        shift = t - o["decisionTs"]
        o = dict(o, decisionTs=t)
        for k in ("entryTs", "exitTs", "scheduledEntryTs", "lastObservedCloseTs"):
            if k in o:
                o[k] += shift
        if o.get("resolvedTs") is not None:
            o["resolvedTs"] += shift
        outs.append(o)
    opts = {"intervalSeconds": H}
    if rng.random() < 0.7:
        opts["reserveBars"] = rng.randint(1, 5)
    return {"outcomes": outs, "options": opts}


def ref_summary(i):
    return E.summarize_outcomes(i["outcomes"], i["options"].get("reserveBars"), i["options"]["intervalSeconds"])


def gen_series(rng):
    n = rng.randint(3, 30)
    ser = []
    for _ in range(rng.randint(1, 3)):
        counts = [rng.choice([0, 0, 1, 2]) for _ in range(n)]
        ser.append({"returns": [round(rng.gauss(0, 0.02), 4) * c if c else 0 for c in counts], "counts": counts})
    return {"series": ser, "options": {"blockLength": rng.randint(1, min(n, 7)), "seed": rng.randint(0, 2 ** 32 - 1),
                                       "replicates": 25, "confidenceLevel": rng.choice([0.8, 0.9, 0.95])}}


def ref_cbb(i):
    o = i["options"]
    return E.circular_block_bootstrap(i["series"], o["blockLength"], o["seed"], o["replicates"], o["confidenceLevel"])


def gen_mbb(rng):
    n = rng.randint(2, 20)
    return {"numbers": [round(rng.gauss(0, 1), 3) for _ in range(n)],
            "options": {"blockLength": rng.randint(1, n), "seed": rng.randint(0, 2 ** 32 - 1), "replicates": 25,
                        "confidenceLevel": rng.choice([0.8, 0.95])}}


def ref_mbb(i):
    o = i["options"]
    return E.moving_block_bootstrap(i["numbers"], o["blockLength"], o["seed"], o["replicates"], o["confidenceLevel"])


def gen_quantile(rng):
    xs = [round(rng.uniform(-5, 5), 3) for _ in range(rng.randint(1, 9))]
    return {"numbers": sorted(xs), "p": rng.choice([0, 0.025, 0.1, 0.5, 0.75, 0.975, 1])}


def gen_pack(rng):
    t, ds = 0, []
    for _ in range(rng.randint(0, 15)):
        t += rng.randint(1, 5) * H
        ds.append({"decisionTs": t})
    return {"decisions": ds, "reserveBars": rng.randint(1, 5)}


def gen_ind(rng):
    return {"bars": gen_bars(rng, 0, rng.randint(1, 25), 50, integer=True, scale=10 ** 6), "w": rng.randint(1, 5), "vw": rng.randint(3, 5),
            "rw": rng.randint(2, 5)}


def ref_ind(i):
    b, w = i["bars"], i["w"]
    return {"sma": E.sma(b, w), "ema": E.ema(b, w), "rsi": E.rsi(b, w), "trueRange": E.true_range(b),
            "atr": E.atr(b, w), "highestHigh": E.highest_high(b, w), "lowestLow": E.lowest_low(b, w),
            "realizedVolatility": E.realized_volatility(b, i["vw"]), "percentRankClose": E.percent_rank(b, i["rw"]),
            "percentRankVolume": E.percent_rank(b, i["rw"], "v")}


KINDS = {
    "sim": (gen_sim, ref_sim, False),
    "paper": (gen_paper, ref_paper, True),
    "summary": (gen_summary, ref_summary, False),
    "cbb": (gen_series, ref_cbb, False),
    "mbb": (gen_mbb, ref_mbb, False),
    "quantile": (gen_quantile, lambda i: E.quantile(i["numbers"], i["p"]), False),
    "pack": (gen_pack, lambda i: E.pack_reservations(i["decisions"], i["reserveBars"]), False),
    "words": (lambda r: {"seed": r.randint(0, 2 ** 32 - 1), "n": 5},
              lambda i: [E.Mulberry32(i["seed"]).next_word() for _ in range(0)] or
              (lambda m: [m.next_word() for _ in range(i["n"])])(E.Mulberry32(i["seed"])), False),
    "ind": (gen_ind, ref_ind, False),
}


def engine_copy(tmp):
    src = os.path.join(ROOT, "packages", "engine", "src")
    dst = os.path.join(tmp, "engine_src")
    os.makedirs(dst)
    for f in os.listdir(src):
        if f.endswith(".ts"):
            text = open(os.path.join(src, f)).read()
            open(os.path.join(dst, f), "w").write(re.sub(r"from '(\./[A-Za-z]+)\.js'", r"from '\1.ts'", text))
    return dst


ABS_FLOOR = 1e-15  # differential only: values that should be exactly 0 can differ by float summation order


_STRICT = compare.close_enough


def close_enough(a, b):
    return abs(a - b) <= ABS_FLOOR or _STRICT(a, b)


def main():
    compare.close_enough = close_enough
    n, seed, show = arg("--n", 400), arg("--seed", 7), arg("--show", 3)
    rng = random.Random(seed)
    cases = []
    for kind in KINDS:
        for _ in range(n):
            cases.append((kind, KINDS[kind][0](rng)))
    with tempfile.TemporaryDirectory() as tmp:
        dst = engine_copy(tmp)
        path = os.path.join(tmp, "cases.jsonl")
        with open(path, "w") as f:
            for kind, inp in cases:
                f.write(json.dumps({"kind": kind, "input": inp}) + "\n")
        proc = subprocess.run(["node", os.path.join(HERE, "engine_driver.mts"), dst, path],
                              capture_output=True, text=True, check=True)
    results = [json.loads(x) for x in proc.stdout.splitlines() if x.strip()]
    assert len(results) == len(cases)
    tally = {}
    examples = {}
    for (kind, inp), res in zip(cases, results):
        try:
            mine, merr = KINDS[kind][1](inp), None
        except Exception as e:  # noqa: BLE001
            mine, merr = None, "%s: %s" % (type(e).__name__, e)
        t = tally.setdefault(kind, [0, 0, 0])
        t[0] += 1
        if "error" in res or merr:
            if "error" in res and merr:
                t[2] += 1  # both reject
                continue
            mm = [("<call>", res.get("error", "<result>"), merr or "<result>", "one side rejects")]
        else:
            mm = []
            compare.diff(res["ok"], mine, kind, mm, ledger=KINDS[kind][2])
        if mm:
            t[1] += 1
            examples.setdefault(kind, []).append((inp, mm))
    print("%-9s %6s %10s %12s" % ("kind", "cases", "mismatch", "both reject"))
    for kind, (c, m, r) in tally.items():
        print("%-9s %6d %10d %12d" % (kind, c, m, r))
    for kind, ex in examples.items():
        for inp, mm in ex[:show]:
            print("\n--- %s mismatch; input: %s" % (kind, json.dumps(inp)[:1500]))
            for p, e, g, k in mm[:8]:
                print("    %s: engine %r, reference %r [%s]" % (p, e, g, k))
    return 0 if not examples else 1


if __name__ == "__main__":
    sys.exit(main())
