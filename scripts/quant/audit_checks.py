"""Run fixed-window, boundary, currency and pool identity probes."""
import argparse
import base64
import hashlib
import json
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from audit_fetch import Client, HOUR, POOL, RAW, agg, epoch, pool, utc


WINDOWS = ("2026-05-08T12:00:00Z", "2026-08-08T12:00:00Z", "2026-11-08T12:00:00Z")
DAY = 24 * HOUR
RPC = ("https://api.mainnet-beta.solana.com", "https://api.mainnet.solana.com")


def fixed_checks():
    client = Client(RAW / "checks")
    client.get("pool_info", POOL, include="base_token,quote_token,dex")
    client.get("trades", POOL + "/trades")
    for repeat in (1, 2):
        for index, date in enumerate(WINDOWS):
            anchor = epoch(date)
            tag = f"{index}_{repeat}"
            agg(client, f"agg_{tag}", anchor - 7 * DAY, anchor)
            pool(client, f"usd_{tag}", before=anchor, limit=169)
            if repeat == 1:
                pool(client, f"token_{index}", before=anchor, limit=169, currency="token")
                pool(client, f"inside_{index}", before=anchor + HOUR - 1, limit=2)
                pool(client, f"before_{index}", before=anchor - 1, limit=2)
                client.get(f"market_{index}", "/coins/solana/market_chart/range",
                           vs_currency="usd", interval="hourly",
                           **{"from": anchor - 7 * DAY, "to": anchor})
        if repeat == 1:
            time.sleep(15)


def quote_checks():
    client = Client(RAW / "quote_checks")
    for index, date in enumerate(WINDOWS):
        anchor = epoch(date)
        client.get(f"usdc_{index}", "/coins/usd-coin/market_chart/range",
                   vs_currency="usd", interval="hourly",
                   **{"from": anchor - 8 * DAY, "to": anchor + HOUR})


def gap_checks():
    from audit_report import load_series, summarize

    client = Client(RAW / "gaps")
    agg_gaps = summarize(load_series(RAW / "aggregate", HOUR))["gaps"]
    for index, gap in enumerate(agg_gaps):
        first, last = epoch(gap["first"]), epoch(gap["last"])
        agg(client, f"agg_gap_{index}", first - 3 * HOUR, last + 3 * HOUR)
    pool_data = load_series(RAW / "pool_60", 60)
    minute_gaps = summarize(pool_data)["gaps"]
    # Longest four plus one deterministic interior gap per 30-day bucket.
    selected = {gap["first"]: gap for gap in sorted(
        minute_gaps, key=lambda gap: (-gap["bars"], gap["first"]))[:4]}
    boundary_gaps = [
        gap for gap in minute_gaps if any(stamp in pool_data.boundaries for stamp in
                                         (epoch(gap["first"]) - 60, epoch(gap["last"]) + 60))
    ]
    selected.update((gap["first"], gap) for gap in boundary_gaps)
    first_data = min(pool_data.rows)
    buckets = {}
    for gap in minute_gaps:
        first = epoch(gap["first"])
        buckets.setdefault((first - first_data) // (30 * DAY), gap)
    selected.update((gap["first"], gap) for gap in buckets.values())
    for index, gap in enumerate(sorted(selected.values(), key=lambda gap: gap["first"])):
        first, last = epoch(gap["first"]), epoch(gap["last"])
        params = {"unit": "minute", "before": last + 180, "limit": gap["bars"] + 7}
        # Both probes reach the gap from a cursor interior to the original page
        # sequence. Default skip and explicit empty intervals are separate reads.
        pool(client, f"minute_sparse_{index}", **params)
        pool(client, f"minute_empty_{index}", **params, include_empty_intervals="true")
    (client.directory / "selection.json").write_text(json.dumps(
        sorted(selected.values(), key=lambda gap: gap["first"]), indent=2) + "\n")


def boundary_checks():
    from audit_report import load_series

    client = Client(RAW / "boundaries")
    for step in (60, 300):
        data = load_series(RAW / f"pool_{step}", step)
        for index, stamp in enumerate(sorted(data.conflicts)[:12]):
            pool(client, f"conflict_{step}_{index}", "minute", aggregate=step // 60,
                 before=stamp + 2 * step, limit=6)
    launch = epoch("2026-05-01T00:00:00Z")
    for unit, aggregate in (("minute", 1), ("minute", 5), ("hour", 1)):
        for shift in (-1, 0, 2 * HOUR):
            pool(client, f"launch_{unit}_{aggregate}_{shift}", unit, aggregate,
                 before=launch + shift, limit=8)


def rpc_call(host, method, params):
    path = RAW / "solana" / f"{method}_{RPC.index(host)}.json"
    if path.exists():
        return json.loads(path.read_text())
    path.parent.mkdir(parents=True, exist_ok=True)
    request = Request(host, json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": method, "params": params,
    }).encode(), headers={"Content-Type": "application/json"})
    started = time.time()
    try:
        with urlopen(request, timeout=15) as response:
            result = json.load(response)
            status = response.status
    except HTTPError as error:
        status = error.code
        result = {}
        error.close()
    except (URLError, TimeoutError, ConnectionError):
        status = "transport_error"
        result = {}
    evidence = {"url": host, "method": method, "params": params, "utc": utc(started),
                "elapsed_ms": round((time.time() - started) * 1000), "status": status,
                "response": result}
    path.write_text(json.dumps(evidence) + "\n")
    return evidence


def rpc_checks():
    address = POOL.rsplit("/", 1)[1]
    for method, options in (("getAccountInfo", {"encoding": "base64"}),
                            ("getSignaturesForAddress", {"limit": 1000})):
        for host in RPC:
            record = rpc_call(host, method, [address, {"commitment": "finalized", **options}])
            result = record["response"].get("result")
            if result is None:
                print(method, host, record["status"], "without RPC result")
                continue
            if method == "getAccountInfo":
                account = result["value"]
                if account is None:
                    print(method, host, "no account")
                    continue
                data = base64.b64decode(account["data"][0])
                if len(data) != 653 or data[:8] != hashlib.sha256(b"account:Whirlpool").digest()[:8]:
                    raise SystemExit("Unexpected Whirlpool account layout")
                print(json.dumps({
                    "slot": result["context"]["slot"], "owner": account["owner"],
                    "tick_spacing": int.from_bytes(data[41:43], "little"),
                    "fee_tier_index": int.from_bytes(data[43:45], "little"),
                    "fee_rate_bps": int.from_bytes(data[45:47], "little") / 100,
                    "mint_a": data[101:133].hex(), "mint_b": data[181:213].hex(),
                }))
            else:
                times = [entry["blockTime"] for entry in result if entry.get("blockTime")]
                print(method, len(result), utc(min(times)) if times else None,
                      utc(max(times)) if times else None)
            break


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("fixed", "gaps", "rpc", "quote", "boundary"))
    args = parser.parse_args()
    {"fixed": fixed_checks, "gaps": gap_checks, "rpc": rpc_checks,
     "quote": quote_checks, "boundary": boundary_checks}[args.mode]()
