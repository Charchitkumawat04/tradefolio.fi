"""Independent Python 3.9 reference of the tradefolio.fi engine, written by A6 from
packages/engine/README.md and ADR 0002 only (the TypeScript source was not read
before this file and compare.py existed). Standard library only.

Prices in float replay are plain floats. Ledger amounts are Python ints (exact).
"""
import math

HOUR = 3600
NANO = 10 ** 9
BPS = 10_000


# --------------------------------------------------------------------------- bars

def bar_usable(b):
    """Valid, priced, OHLC-consistent and not flat."""
    if b is None or not b.get("valid"):
        return False
    o, h, l, c = b["o"], b["h"], b["l"], b["c"]
    if not (o > 0 and h > 0 and l > 0 and c > 0):
        return False
    if not (l <= o <= h and l <= c <= h):
        return False
    return not (o == h == l == c)


def runs(bars, interval=HOUR):
    """run[k] = length of the contiguous usable run ending at k (0 if k unusable)."""
    out, prev = [], None
    r = 0
    for b in bars:
        if not bar_usable(b):
            r = 0
        elif prev is not None and bar_usable(prev) and b["openTs"] == prev["closeTs"] and r > 0:
            r += 1
        else:
            r = 1
        out.append(r)
        prev = b
    return out


# --------------------------------------------------------------------------- indicators

def sma(bars, w, interval=HOUR):
    rn = runs(bars, interval)
    return [math.fsum(bars[j]["c"] for j in range(k - w + 1, k + 1)) / w if rn[k] >= w else None
            for k in range(len(bars))]


def ema(bars, w, interval=HOUR):
    rn = runs(bars, interval)
    out, cur = [], None
    alpha = 2 / (w + 1)
    for k, b in enumerate(bars):
        if rn[k] < w:
            cur = None
            out.append(None)
            continue
        if rn[k] == w:
            cur = math.fsum(bars[j]["c"] for j in range(k - w + 1, k + 1)) / w
        else:
            cur = cur + alpha * (b["c"] - cur)
        out.append(cur)
    return out


def rsi(bars, w, interval=HOUR):
    rn = runs(bars, interval)
    out, g, lo = [], None, None
    for k, b in enumerate(bars):
        if rn[k] < w + 1:
            g = lo = None
            out.append(None)
            continue
        if rn[k] == w + 1:
            ch = [bars[j]["c"] - bars[j - 1]["c"] for j in range(k - w + 1, k + 1)]
            g = math.fsum(max(x, 0.0) for x in ch) / w
            lo = math.fsum(max(-x, 0.0) for x in ch) / w
        else:
            x = b["c"] - bars[k - 1]["c"]
            g = g + (max(x, 0.0) - g) / w
            lo = lo + (max(-x, 0.0) - lo) / w
        if g == 0 and lo == 0:
            out.append(50.0)
        elif lo == 0:
            out.append(100.0)
        elif g == 0:
            out.append(0.0)
        else:
            out.append(100 * g / (g + lo))
    return out


def true_range(bars, interval=HOUR):
    rn = runs(bars, interval)
    out = []
    for k, b in enumerate(bars):
        if rn[k] == 0:
            out.append(None)
        elif rn[k] == 1:
            out.append(b["h"] - b["l"])
        else:
            pc = bars[k - 1]["c"]
            out.append(max(b["h"] - b["l"], abs(b["h"] - pc), abs(b["l"] - pc)))
    return out


def atr(bars, w, interval=HOUR):
    rn = runs(bars, interval)
    tr = true_range(bars, interval)
    out, cur = [], None
    for k in range(len(bars)):
        if rn[k] < w:
            cur = None
            out.append(None)
            continue
        if rn[k] == w:
            cur = math.fsum(tr[j] for j in range(k - w + 1, k + 1)) / w
        else:
            cur = cur + (tr[k] - cur) / w
        out.append(cur)
    return out


def highest_high(bars, w, interval=HOUR):
    rn = runs(bars, interval)
    return [max(bars[j]["h"] for j in range(k - w + 1, k + 1)) if rn[k] >= w else None for k in range(len(bars))]


def lowest_low(bars, w, interval=HOUR):
    rn = runs(bars, interval)
    return [min(bars[j]["l"] for j in range(k - w + 1, k + 1)) if rn[k] >= w else None for k in range(len(bars))]


def realized_volatility(bars, w, interval=HOUR):
    if w < 3:
        raise ValueError("W >= 3")
    rn = runs(bars, interval)
    out = []
    for k in range(len(bars)):
        if rn[k] < w:
            out.append(None)
            continue
        xs = [math.log(bars[j]["c"] / bars[j - 1]["c"]) for j in range(k - w + 2, k + 1)]
        m = math.fsum(xs) / len(xs)
        out.append(math.sqrt(math.fsum((x - m) ** 2 for x in xs) / (w - 2)))
    return out


def percent_rank(bars, w, field="c", interval=HOUR):
    if w < 2:
        raise ValueError("W >= 2")
    rn = runs(bars, interval)
    # a null volume breaks a volume rank run
    vr = []
    r = 0
    for k, b in enumerate(bars):
        ok = rn[k] > 0 and b.get(field) is not None
        if not ok:
            r = 0
        elif rn[k] == 1 or r == 0:
            r = 1
        else:
            r += 1
        vr.append(r)
    out = []
    for k, b in enumerate(bars):
        if vr[k] < w:
            out.append(None)
            continue
        cur = b[field]
        prior = [bars[j][field] for j in range(k - w + 1, k)]
        below = sum(1 for x in prior if x < cur)
        eq = sum(1 for x in prior if x == cur)
        out.append((below + 0.5 * eq) / (w - 1))
    return out


# --------------------------------------------------------------------------- float replay

def _cost_fracs(costs):
    f = costs["feeBpsPerSide"] / BPS
    sl = (costs["halfSpreadBps"] + costs["slippageBpsPerSide"]) / BPS
    return f, sl


def simulate_trade(decision_bar, bars, spec, costs, qty=1.0, same_bar_rule="STOP_FIRST",
                   entry_delay_bars=1, interval=HOUR, manual_close_ts=None):
    long = spec["direction"] == "LONG"
    f, fr = _cost_fracs(costs)
    c = decision_bar["closeTs"]
    decision = {"decisionTs": c}
    sched = c + entry_delay_bars * interval if entry_delay_bars >= 1 else c
    # find scheduled entry row; earlier future rows are observed but cannot fill
    if manual_close_ts is not None and manual_close_ts < sched + 1:
        raise ValueError("manualCloseTs must be after the scheduled entry open")  # aligned with engine (A6 dispute 2)
    if "slPct" not in spec:
        dc = decision_bar["c"]
        if not (spec["slPrice"] < dc < spec["tpPrice"] if long else spec["tpPrice"] < dc < spec["slPrice"]):
            raise ValueError("absolute barriers must bracket decision close")  # aligned with engine (A6 dispute 2)
    k = 0
    while k < len(bars) and bars[k]["openTs"] < sched:
        k += 1
    if k >= len(bars):
        return dict(status="NO_FILL", scheduledEntryTs=sched, resolvedTs=None, reason="ENTRY_NOT_OBSERVED", **decision)
    eb = bars[k]
    if eb["openTs"] > sched:
        return dict(status="NO_FILL", scheduledEntryTs=sched, resolvedTs=eb["openTs"], reason="MISSING_ENTRY_BAR",
                    **decision)
    if not bar_usable(eb):
        return dict(status="NO_FILL", scheduledEntryTs=sched, resolvedTs=eb["closeTs"], reason="INVALID_ENTRY_BAR",
                    **decision)
    entry = eb["o"] * (1 + fr) if long else eb["o"] * (1 - fr)
    if "slPct" in spec:
        if long:
            slp, tpp = entry * (1 - spec["slPct"]), entry * (1 + spec["tpPct"])
        else:
            slp, tpp = entry * (1 + spec["slPct"]), entry * (1 - spec["tpPct"])
    else:
        slp, tpp = spec["slPrice"], spec["tpPrice"]
    if slp <= 0 or tpp <= 0 or not (slp < entry < tpp if long else tpp < entry < slp):
        # reason code not named in the README; engine name adopted after reading types.ts (A6 dispute 1)
        return dict(status="NO_FILL", scheduledEntryTs=sched, resolvedTs=eb["closeTs"], reason="BARRIERS_AT_FILL",
                    **decision)
    entry_ts = eb["openTs"]
    base = dict(decisionTs=c, entryPrice=entry, slPrice=slp, tpPrice=tpp, entryTs=entry_ts)
    horizon = spec["horizonBars"]

    def close(ref, ts, reason):
        exitp = ref * (1 - fr) if long else ref * (1 + fr)
        gross = qty * (exitp - entry) if long else qty * (entry - exitp)
        fees = qty * f * (entry + exitp)
        net = gross - fees
        per = net / qty
        return dict(status="CLOSED", exitTs=ts, exitPrice=exitp, exitReason=reason, grossPnl=gross, fees=fees,
                    netPnl=net, netReturn=per / (entry * (1 + f)), r=per / abs(entry - slp), **base)

    def worse(o):
        return min(o, slp) if long else max(o, slp)

    last_close = eb["closeTs"]
    idx = k
    for held in range(1, horizon + 1):
        expect = entry_ts + (held - 1) * interval
        b = bars[idx] if idx < len(bars) else None
        if b is None:
            return dict(status="UNRESOLVED", lastObservedCloseTs=last_close, gapPending=False, **base)
        if b["openTs"] != expect or not bar_usable(b):
            # gap: no barrier, timeout or manual exit during it; recover at first later usable open
            if b["openTs"] == expect:
                last_close = b["closeTs"]
                idx += 1
            while idx < len(bars) and not bar_usable(bars[idx]):
                last_close = bars[idx]["closeTs"]
                idx += 1
            if idx >= len(bars):
                return dict(status="UNRESOLVED", lastObservedCloseTs=last_close, gapPending=True, **base)
            rb = bars[idx]
            return close(worse(rb["o"]), rb["openTs"], "GAP")
        o, h, l = b["o"], b["h"], b["l"]
        # open first (also on the entry interval), then a manual request scheduled at/before this open
        if (o <= slp) if long else (o >= slp):
            return close(o, b["openTs"], "SL")
        if (o >= tpp) if long else (o <= tpp):
            return close(tpp, b["openTs"], "TP")
        if held > 1 and manual_close_ts is not None and manual_close_ts <= b["openTs"]:
            return close(o, b["openTs"], "MANUAL")
        hs = (l <= slp) if long else (h >= slp)
        ht = (h >= tpp) if long else (l <= tpp)
        if hs and ht:
            if same_bar_rule == "TARGET_FIRST":
                return close(tpp, b["closeTs"], "TP")
            return close(slp, b["closeTs"], "SL")
        if hs:
            return close(slp, b["closeTs"], "SL")
        if ht:
            return close(tpp, b["closeTs"], "TP")
        last_close = b["closeTs"]
        if held == horizon:
            return close(b["c"], b["closeTs"], "TIMEOUT")
        idx += 1
    raise AssertionError("unreachable")


# --------------------------------------------------------------------------- integer ledger

def _ceil_div(a, b):
    return -((-a) // b)


def buy_fill(ref, fr_bps):
    return _ceil_div(ref * (BPS + fr_bps), BPS)


def sell_fill(ref, fr_bps):
    return (ref * (BPS - fr_bps)) // BPS


def affordable_qty(price, budget, fee_bps):
    def cost(q):
        return _ceil_div(price * q, NANO) + (price * q * fee_bps) // (NANO * BPS)
    hi = (budget * NANO) // price + 1
    lo = 0
    while lo < hi:  # largest q with cost(q) <= budget
        mid = (lo + hi + 1) // 2
        if cost(mid) <= budget:
            lo = mid
        else:
            hi = mid - 1
    return lo


class Ledger:
    def __init__(self, starting):
        self.starting = starting
        self.cash = starting
        self.realized = 0
        self.fees = 0
        self.res = None

    def snapshot(self):
        return {"startingCashMicroUsd": self.starting, "cashMicroUsd": self.cash,
                "realizedPnlMicroUsd": self.realized, "feesPaidMicroUsd": self.fees,
                "reservation": None if self.res is None else dict(self.res, **(
                    {"position": dict(self.res["position"])} if "position" in self.res else {}))}


class PaperOrder:
    """Reducer for one paper order on an integer ledger."""

    def __init__(self, ledger, request, costs, decision_bar, entry_delay_bars=1, interval=HOUR):
        if request.get("leverage", 1) != 1:
            raise ValueError("1x only")
        if ledger.res is not None:
            raise ValueError("one active reservation")
        budget = request["notionalMicroUsd"]
        if not (isinstance(budget, int) and budget > 0) or budget > ledger.cash:
            raise ValueError("insufficient cash")
        self.L = ledger
        self.req = request
        self.costs = costs
        self.long = request["direction"] == "LONG"
        self.fee_bps = costs["feeBpsPerSide"]
        self.fr_bps = costs["halfSpreadBps"] + costs["slippageBpsPerSide"]
        self.decision_bar = decision_bar
        self.interval = interval
        self.sched = decision_bar["closeTs"] + entry_delay_bars * interval
        self.status = "PENDING"
        self.last_bar = None
        self.last_close = decision_bar["closeTs"]
        self.manual_ts = None
        self.gap = False
        self.held = 0
        self.entry = None
        self.terminal = None
        self.events = [{"type": "RESERVE", "orderId": request["id"], "budgetMicroUsd": budget,
                        "direction": request["direction"], "feeBpsPerSide": self.fee_bps}]

    # events -> ledger
    def apply(self, events):
        L = self.L
        for ev in events:
            t = ev["type"]
            if t == "RESERVE":
                L.cash -= ev["budgetMicroUsd"]
                L.res = {"orderId": ev["orderId"], "direction": ev["direction"], "feeBpsPerSide": ev["feeBpsPerSide"],
                         "status": "PENDING", "budgetMicroUsd": ev["budgetMicroUsd"]}
            elif t == "RELEASE":
                L.cash += L.res["budgetMicroUsd"]
                L.res = None
            elif t == "OPEN":
                e = self.entry
                L.cash += L.res["budgetMicroUsd"] - e["collateralMicroUsd"] - e["entryFeeMicroUsd"]
                L.fees += e["entryFeeMicroUsd"]
                L.res = {"orderId": L.res["orderId"], "direction": L.res["direction"],
                         "feeBpsPerSide": L.res["feeBpsPerSide"], "status": "OPEN",
                         "position": {"qtyNano": e["qtyNano"], "collateralMicroUsd": e["collateralMicroUsd"],
                                      "entryFeeMicroUsd": e["entryFeeMicroUsd"], "entryPrice": e["entryPrice"],
                                      "direction": e["direction"], "feeBpsPerSide": e["feeBpsPerSide"]}}
            elif t == "CLOSE":
                s = self.terminal["settlement"]
                L.cash += s["releasedMicroUsd"]
                L.fees += s["exitFeeMicroUsd"]
                L.realized += s["netPnl"]
                L.res = None
        return events

    def place(self):
        return self.apply(list(self.events))

    def request_manual_close(self, ts=None):
        """README: accepts only an open order and the first request at/after its last processed close."""
        if self.status != "OPEN":
            raise ValueError("not open")
        ts = self.last_close if ts is None else ts
        if ts < self.last_close:
            raise ValueError("manual request before last processed close")
        if self.manual_ts is None:
            self.manual_ts = ts

    def equity(self, mark=None):
        L = self.L
        if L.res is None:
            return L.cash
        if L.res["status"] == "PENDING":
            return L.cash + L.res["budgetMicroUsd"]
        p = L.res["position"]
        diff = (mark - p["entryPrice"]) if self.long else (p["entryPrice"] - mark)
        return L.cash + max(0, p["collateralMicroUsd"] + (p["qtyNano"] * diff) // NANO)

    def _open(self, bar):
        ep = buy_fill(bar["o"], self.fr_bps) if self.long else sell_fill(bar["o"], self.fr_bps)
        slp, tpp = self.req["slPrice"], self.req["tpPrice"]
        ok_dec = slp < self.decision_bar["c"] < tpp if self.long else tpp < self.decision_bar["c"] < slp
        ok_ent = slp < ep < tpp if self.long else tpp < ep < slp
        if ep <= 0 or not ok_dec or not ok_ent:
            return "BARRIERS_AT_FILL"
        q = affordable_qty(ep, self.req["notionalMicroUsd"], self.fee_bps)
        if q == 0:
            return "SIZE_TOO_SMALL"
        return {"qtyNano": q, "collateralMicroUsd": _ceil_div(ep * q, NANO),
                "entryFeeMicroUsd": (ep * q * self.fee_bps) // (NANO * BPS), "entryPrice": ep,
                "slPrice": slp, "tpPrice": tpp, "entryTs": bar["openTs"], "direction": self.req["direction"],
                "feeBpsPerSide": self.fee_bps}

    def _close(self, ref, ts, reason):
        e = self.entry
        xp = sell_fill(ref, self.fr_bps) if self.long else buy_fill(ref, self.fr_bps)
        q = e["qtyNano"]
        diff = (xp - e["entryPrice"]) if self.long else (e["entryPrice"] - xp)
        gross = (q * diff) // NANO
        xfee = (xp * q * self.fee_bps) // (NANO * BPS)
        rel = e["collateralMicroUsd"] + gross - xfee
        adj = 0
        if rel < 0:
            adj, rel = -rel, 0
        self.terminal = {"entry": e, "exit": {"ts": ts, "reference": ref, "reason": reason}, "exitPrice": xp,
                         "settlement": {"grossPnl": gross, "exitFeeMicroUsd": xfee,
                                        "fees": e["entryFeeMicroUsd"] + xfee,
                                        "netPnl": gross - e["entryFeeMicroUsd"] - xfee + adj,
                                        "collateralAdjustmentMicroUsd": adj, "releasedMicroUsd": rel}}
        self.status = "CLOSED"
        return {"type": "CLOSE", "orderId": self.req["id"], "exitPrice": xp}

    def _cancel(self, reason):
        self.status = "CANCELLED"
        self.terminal = {"reason": reason}
        return [{"type": "RELEASE", "orderId": self.req["id"]}]

    def step(self, bar):
        if self.last_bar is not None:
            if bar == self.last_bar:
                return []
            if bar["openTs"] <= self.last_bar["openTs"]:
                raise ValueError("older or revised bar")
        self.last_bar = dict(bar)
        if self.status in ("CLOSED", "CANCELLED"):
            return []
        evs = []
        if self.status == "PENDING":
            if bar["openTs"] < self.sched:
                return []
            if bar["openTs"] > self.sched:
                return self._cancel("MISSING_ENTRY_BAR")
            if not bar_usable(bar):
                return self._cancel("INVALID_ENTRY_BAR")
            e = self._open(bar)
            if isinstance(e, str):
                return self._cancel(e)
            self.entry = e
            self.status = "OPEN"
            evs.append({"type": "OPEN", "orderId": self.req["id"], "entryPrice": e["entryPrice"]})
            self.held = 0
            self.next_open = bar["openTs"]
        e = self.entry
        slp, tpp = e["slPrice"], e["tpPrice"]
        L = self.long

        def gap_exit():
            return self._close(min(bar["o"], slp) if L else max(bar["o"], slp), bar["openTs"], "GAP")
        if self.gap or bar["openTs"] != self.next_open:
            # an observed invalid bar, or one or more missing intervals, precede this row
            if bar_usable(bar):
                evs.append(gap_exit())
            else:
                self.gap = True
                self.last_close = bar["closeTs"]
            return evs
        if not bar_usable(bar):
            self.gap = True
            self.last_close = bar["closeTs"]
            return evs
        self.held += 1
        o, h, lo, c = bar["o"], bar["h"], bar["l"], bar["c"]
        if (o <= slp) if L else (o >= slp):
            evs.append(self._close(o, bar["openTs"], "SL"))
            return evs
        if (o >= tpp) if L else (o <= tpp):
            evs.append(self._close(tpp, bar["openTs"], "TP"))
            return evs
        if self.manual_ts is not None and self.manual_ts <= bar["openTs"]:
            evs.append(self._close(o, bar["openTs"], "MANUAL"))
            return evs
        hs = (lo <= slp) if L else (h >= slp)
        ht = (h >= tpp) if L else (lo <= tpp)
        if hs:
            evs.append(self._close(slp, bar["closeTs"], "SL"))
            return evs
        if ht:
            evs.append(self._close(tpp, bar["closeTs"], "TP"))
            return evs
        if self.held >= self.req["horizonBars"]:
            evs.append(self._close(c, bar["closeTs"], "TIMEOUT"))
            return evs
        self.last_close = bar["closeTs"]
        self.next_open = bar["closeTs"]
        return evs


# --------------------------------------------------------------------------- reservations and statistics

def pack_reservations(decisions, reserve_bars, interval=HOUR):
    out, block = [], None
    prev = None
    for d in decisions:
        t = d["decisionTs"]
        if prev is not None and t <= prev:
            raise ValueError("decision times must be strictly increasing")
        prev = t
        if block is None or t >= block:
            out.append(d)
            block = t + reserve_bars * interval
    return out


CLOSED_REASONS = ("TP", "SL", "TIMEOUT", "MANUAL", "GAP")


def _counts(xs):
    n = len(xs)
    c = {"n": n, "tp": 0, "sl": 0, "timeout": 0, "manual": 0, "gap": 0, "noFill": 0, "unresolved": 0}
    key = {"TP": "tp", "SL": "sl", "TIMEOUT": "timeout", "MANUAL": "manual", "GAP": "gap"}
    for x in xs:
        if x["status"] == "CLOSED":
            c[key[x["exitReason"]]] += 1
        elif x["status"] == "NO_FILL":
            c["noFill"] += 1
        elif x["status"] == "UNRESOLVED":
            c["unresolved"] += 1
    closed = sum(c[k] for k in ("tp", "sl", "timeout", "manual", "gap"))
    for k, name in (("tp", "tpFirstFraction"), ("sl", "slFirstFraction"), ("timeout", "timeoutFraction")):
        c[name] = c[k] / n if n else None
    c["fillCoverage"] = (n - c["noFill"]) / n if n else None
    c["closedCoverage"] = closed / n if n else None
    return c


def summarize_outcomes(outcomes, reserve_bars=None, interval=HOUR, allocation=1.0, pf_basis="NET_RETURN"):
    srt = sorted(outcomes, key=lambda x: x["decisionTs"])
    sel, block = [], -math.inf
    for x in srt:
        if x["decisionTs"] < block:
            continue
        sel.append(x)
        until = x["decisionTs"] + (reserve_bars * interval if reserve_bars else 0)
        if x["status"] == "CLOSED":
            res = x["exitTs"]
        elif x["status"] == "NO_FILL":
            res = x["resolvedTs"] if x.get("resolvedTs") is not None else math.inf
        else:
            res = math.inf
        block = max(until, res)
    closed = [x for x in sel if x["status"] == "CLOSED"]
    rs = [x["r"] for x in closed]
    nets = [x["netReturn"] for x in closed]
    if pf_basis == "NET_PNL":
        vals = [x["netPnl"] for x in closed]
    else:
        vals = nets
    pos = math.fsum(v for v in vals if v > 0)
    neg = -math.fsum(v for v in vals if v < 0)
    cum = peak = 0.0
    ddr = 0.0
    for r in rs:
        cum += r
        peak = max(peak, cum)
        ddr = max(ddr, peak - cum)
    eq = [1.0]
    ddf = 0.0
    pk = 1.0
    for v in nets:
        eq.append(max(0.0, eq[-1] * (1 + allocation * v)) if eq[-1] > 0 else 0.0)
        pk = max(pk, eq[-1])
        if pk > 0:
            ddf = max(ddf, (pk - eq[-1]) / pk)
    srs = sorted(rs)
    return {
        "raw": _counts(outcomes),
        "nonOverlapping": _counts(sel),
        "selectedDecisionTs": [x["decisionTs"] for x in sel],
        "closedCount": len(closed),
        "netExpectancyR": math.fsum(rs) / len(rs) if rs else None,
        "medianR": quantile(srs, 0.5) if rs else None,
        "worstR": srs[0] if rs else None,
        "profitFactor": (pos / neg) if neg > 0 else None,
        "maxDrawdownR": ddr if rs else None,
        "maxDrawdownFraction": ddf if rs else None,
        "equityPath": eq,
    }


# --------------------------------------------------------------------------- random numbers and resampling

class Mulberry32:
    def __init__(self, seed):
        self.state = seed & 0xFFFFFFFF

    def next_word(self):
        self.state = (self.state + 0x6D2B79F5) & 0xFFFFFFFF
        t = self.state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return (t ^ (t >> 14)) & 0xFFFFFFFF

    def next_float(self):
        return self.next_word() / 4294967296.0

    def index(self, n):
        return int(self.next_float() * n)


def quantile(sorted_xs, p):
    """Linear interpolation at (n-1) * p on an ascending sample."""
    n = len(sorted_xs)
    if n == 0:
        return None
    h = (n - 1) * p
    lo = math.floor(h)
    hi = min(lo + 1, n - 1)
    return sorted_xs[lo] + (h - lo) * (sorted_xs[hi] - sorted_xs[lo])


def _interval(draws, level):
    v = sorted(d for d in draws if d is not None)
    a = (1 - level) / 2
    return (quantile(v, a), quantile(v, 1 - a), len(v))


def circular_block_bootstrap(series, block, seed, replicates, level=0.95):
    n = len(series[0]["counts"]) if series else 0
    if n == 0:
        return [{"point": None, "lo": None, "hi": None, "validReplicates": 0, "draws": []} for _ in series]
    for s in series:
        if len(s["counts"]) != n or len(s["returns"]) != n:
            raise ValueError("series must be aligned")
    if n < block:
        raise ValueError("series shorter than one block")
    rng = Mulberry32(seed)
    nblocks = -(-n // block)
    idx_reps = []
    for _ in range(replicates):
        idx = []
        for _b in range(nblocks):
            st = rng.index(n)
            idx.extend((st + k) % n for k in range(block))
        idx_reps.append(idx[:n])
    out = []
    for s in series:
        cs = sum(s["counts"])
        point = math.fsum(s["returns"]) / cs if cs else None
        draws = []
        for idx in idx_reps:
            c = sum(s["counts"][i] for i in idx)
            draws.append(math.fsum(s["returns"][i] for i in idx) / c if c else None)
        lo, hi, nv = _interval(draws, level)
        out.append({"point": point, "lo": lo, "hi": hi, "validReplicates": nv, "draws": draws})
    return out


def moving_block_bootstrap(xs, block, seed, replicates, level=0.95):
    n = len(xs)
    if n == 0:
        return {"point": None, "lo": None, "hi": None, "validReplicates": 0, "draws": []}
    if n < block:
        raise ValueError("series shorter than one block")
    rng = Mulberry32(seed)
    starts = n - block + 1
    nblocks = -(-n // block)
    draws = []
    for _ in range(replicates):
        vals = []
        for _b in range(nblocks):
            st = rng.index(starts)
            vals.extend(xs[st:st + block])
        vals = vals[:n]
        draws.append(math.fsum(vals) / n)
    lo, hi, nv = _interval(draws, level)
    return {"point": math.fsum(xs) / n, "lo": lo, "hi": hi, "validReplicates": nv, "draws": draws}
