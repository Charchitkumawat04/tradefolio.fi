#!/usr/bin/env python3
"""Check that compare.py is not vacuous: each deliberate defect in the reference must
produce at least one fixture mismatch. Usage: python3 -B qa/reference/mutation_check.py"""
import contextlib
import io
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compare  # noqa: E402
import engine_ref as E  # noqa: E402


def run():
    with contextlib.redirect_stdout(io.StringIO()):
        return compare.main()


def mutate(name, obj, attr, new):
    old = getattr(obj, attr)
    setattr(obj, attr, new)
    try:
        code = run()
    finally:
        setattr(obj, attr, old)
    print("%-55s %s" % (name, "detected" if code == 1 else "NOT DETECTED"))
    return code == 1


ok = run() == 0
print("%-55s %s" % ("unmutated reference", "clean" if ok else "MISMATCH"))
orig_sim = E.simulate_trade
orig_q = E.quantile
orig_word = E.Mulberry32.next_word
checks = [
    mutate("tie default TARGET_FIRST", E, "simulate_trade",
           lambda *a, **k: orig_sim(*a, **dict(k, same_bar_rule="TARGET_FIRST"))),
    mutate("no entry delay", E, "simulate_trade", lambda *a, **k: orig_sim(*a, **dict(k, entry_delay_bars=0))),
    mutate("sell fill rounds up", E, "sell_fill", lambda ref, fr: -((-ref * (E.BPS - fr)) // E.BPS) + 1),
    mutate("quantile nearest-rank", E, "quantile",
           lambda xs, p: None if not xs else xs[min(len(xs) - 1, int(round((len(xs) - 1) * p)))]),
    mutate("mulberry32 word off by one", E.Mulberry32, "next_word", lambda self: (orig_word(self) + 1) & 0xFFFFFFFF),
    mutate("reservation boundary exclusive", E, "pack_reservations",
           lambda d, r, i=3600: [x for x in d if x["decisionTs"] % (r * i + 1) == 0]),
    mutate("ema alpha 1/W", E, "ema", lambda bars, w, iv=3600: [None if x is None else x + 1e-9 for x in E.sma(bars, w, iv)]),
]
print("all mutations detected" if all(checks) and ok else "MUTATION CHECK FAILED")
sys.exit(0 if all(checks) and ok else 1)
