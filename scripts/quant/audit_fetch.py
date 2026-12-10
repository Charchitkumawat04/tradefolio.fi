"""Fetch independent CoinGecko evidence. Run from the worktree root with Python 3.9."""
import argparse
import fcntl
import hashlib
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


POOL = "/onchain/networks/solana/pools/Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE"
AGG = "/coins/solana/ohlc/range"
RAW = Path("data/raw/a3")
HOUR = 3600
MINUTE = 60
AUDIT_COINS = ("solana", "bitcoin", "ethereum")
EXTENSION_START = "2018-02-08T00:00:00Z"
EXTENSION_CUTOFF = "2026-12-10T07:27:25Z"
EXTENSION_WINDOWS = ("2026-05-08T12:00:00Z", "2026-08-08T12:00:00Z", "2026-11-08T12:00:00Z")
EXTENSION_GAPS = (("2021-01-10T09:00:00Z", "2021-01-10T11:00:00Z"),
                  ("2022-05-23T01:00:00Z", "2022-05-24T04:00:00Z"),
                  ("2022-10-07T20:00:00Z", "2022-10-08T06:00:00Z"))
EXTENSION_BUDGET = RAW / "T-A3-04-attempts.jsonl"
EXTENSION_CAP = 300


def epoch(value):
    return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp())


def utc(value):
    return datetime.fromtimestamp(value, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def reserve_extension_call(name, path, attempt):
    with EXTENSION_BUDGET.open("a+") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        handle.seek(0)
        if sum(1 for line in handle) >= EXTENSION_CAP:
            raise SystemExit("T-A3-04 CoinGecko attempt budget reached")
        handle.write(json.dumps({"name": name, "path": path, "attempt": attempt,
                                  "reserved_utc": utc(time.time())}) + "\n")
        handle.flush()


class Client:
    def __init__(self, directory, reserve_call=None):
        self.directory = directory
        directory.mkdir(parents=True, exist_ok=True)
        self.log = directory / "calls.jsonl"
        self.opener = build_opener(NoRedirect)
        self.reserve_call = reserve_call
        env = {}
        for line in Path(".env").read_text().splitlines():
            name, separator, value = line.strip().partition("=")
            if separator and name in {"COINGECKO_API_KEY", "COINGECKO_BASE_URL"}:
                env[name] = value.strip().strip("'\"")
        self.key = env.get("COINGECKO_API_KEY")
        self.base = env.get("COINGECKO_BASE_URL", "").rstrip("/")
        url = urlsplit(self.base)
        if (not self.key or url.netloc != "pro-api.coingecko.com" or url.scheme != "https"
                or url.path != "/api/v3" or url.query or url.fragment):
            raise SystemExit("Missing key or unexpected CoinGecko Pro base URL in .env")
        self.key_bytes = self.key.encode()
        self.cached_calls = {}
        if self.log.exists():
            with self.log.open() as handle:
                self.cached_calls = {entry["name"]: entry for entry in map(json.loads, handle)
                                     if entry["status"] == 200}

    def get(self, name, path, **params):
        dest = self.directory / (name + ".json")
        if dest.exists():
            cached = self.cached_calls.get(name)
            body = dest.read_bytes()
            if (not cached or cached["params"] != params or cached["path"] != path
                    or cached["sha256"] != hashlib.sha256(body).hexdigest()):
                raise SystemExit(f"{name}: cached data does not match request or digest")
            return json.loads(body)
        url = self.base + path + ("?" + urlencode(params) if params else "")
        request = Request(url, headers={"x-cg-pro-api-key": self.key})
        for attempt in range(2):
            if self.reserve_call is not None:
                self.reserve_call(name, path, attempt + 1)
            else:
                call_count = 0
                for log in RAW.glob("*/calls.jsonl"):
                    with log.open() as handle:
                        call_count += sum(1 for line in handle)
                if call_count >= 1500:
                    raise SystemExit("CoinGecko call budget reached")
            started = time.time()
            body = None
            retry_after = ""
            try:
                with self.opener.open(request, timeout=25) as response:
                    status = response.status
                    body = response.read()
            except HTTPError as error:
                status = error.code
                retry_after = error.headers.get("Retry-After", "")
                error.close()
            except (URLError, TimeoutError, ConnectionError):
                status = "transport_error"
            if body is not None and self.key_bytes in body:
                raise SystemExit("Response contained credential bytes and was discarded")
            record = {
                "name": name, "path": path, "params": params, "start_utc": utc(started),
                "end_utc": utc(time.time()), "elapsed_ms": round((time.time() - started) * 1000),
                "status": status, "attempt": attempt + 1,
                "sha256": hashlib.sha256(body).hexdigest() if body is not None else None,
            }
            with self.log.open("a") as handle:
                handle.write(json.dumps(record) + "\n")
            if body is not None:
                result = json.loads(body)
                dest.write_bytes(body)
                self.cached_calls[name] = record
                return result
            if attempt == 0 and (status in (429, "transport_error") or isinstance(status, int) and status >= 500):
                wait = int(retry_after) if retry_after.isdigit() else 3
                if wait <= 60:
                    time.sleep(max(wait, 3))
                    continue
            raise SystemExit(f"{name}: request failed with status {status}")


def agg(client, name, start, end, coin_id="solana"):
    path = AGG if coin_id == "solana" else f"/coins/{coin_id}/ohlc/range"
    return client.get(name, path, vs_currency="usd", interval="hourly", **{"from": start, "to": end})


def pool(client, name, unit="hour", aggregate=1, limit=1000, before=None, **params):
    query = {"aggregate": aggregate, "limit": limit, "currency": "usd", "token": "base", **params}
    if before is not None:
        query["before_timestamp"] = before
    result = client.get(name, POOL + "/ohlcv/" + unit, **query)
    return result["data"]["attributes"]["ohlcv_list"]


def save(name, value):
    path = Path("data/cache/a3") / (name + ".json")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2) + "\n")


def live():
    marker = Path("data/cache/a3/live_start.json")
    if marker.exists():
        print("Retained the recorded live snapshots", flush=True)
        return
    if any((RAW / "live").glob("*.json")):
        raise SystemExit("Live snapshots were interrupted. Retain them separately for a new observation")
    base = int(time.time())
    client = Client(RAW / "live")
    for read in (1, 2):
        now = int(time.time())
        agg(client, f"agg_{read}", now - 12 * HOUR, now)
        pool(client, f"hour_{read}", limit=6)
        pool(client, f"minute_{read}", "minute", limit=6)
        if read == 1:
            time.sleep(12)
    save("live_start", utc(base))


def aggregate_windows(start, cutoff):
    width = 30 * 24 * HOUR
    for index, left in enumerate(range(start, cutoff, width)):
        yield f"page_{index:03d}", left, min(left + width + 2 * HOUR, cutoff)


def aggregate_history(cutoff, coin_id="solana"):
    extension = coin_id != "solana"
    directory = RAW / coin_id if extension else RAW
    client = Client(directory / "aggregate", reserve_extension_call if extension else None)
    start = epoch(EXTENSION_START if extension else "2020-04-01T00:00:00Z")
    for name, left, right in aggregate_windows(start, cutoff):
        agg(client, name, left, right, coin_id)
    print("Aggregate sweep complete", flush=True)


def early_windows():
    width = 30 * 24 * HOUR
    for index in range(24):
        right = epoch(EXTENSION_START) - index * width
        yield f"page_{index:03d}", right - width, right + 2 * HOUR


def hourly_edge(windows):
    candidates = []
    for window in windows:
        timestamps = sorted({item[0] // 1000 for item in window})
        sequence = 0
        for index, (left, right) in enumerate(zip(timestamps, timestamps[1:])):
            sequence = sequence + 1 if right - left == HOUR else 0
            if sequence == 24:
                candidates.append(timestamps[index + 1 - sequence])
    return min(candidates, default=epoch(EXTENSION_START))


def edge_controls(first_hour):
    day = 24 * HOUR
    midnight = first_hour // day * day
    yield "hourly_transition", midnight - 7 * day, midnight + 14 * day
    yield "pre_hourly_control", midnight - 14 * day, first_hour - 1


def extension_early(coin_id):
    client = Client(RAW / coin_id / "early", reserve_extension_call)
    observed = []
    for name, start, end in early_windows():
        page = agg(client, name, start, end, coin_id)
        if not page:
            break
        observed.append(page)
    for name, start, end in edge_controls(hourly_edge(observed)):
        agg(client, name, start, end, coin_id)
    print("Early cadence sweep and boundary controls complete", flush=True)


def extension_checks(coin_id):
    client = Client(RAW / coin_id / "checks", reserve_extension_call)
    for repeat in (1, 2):
        for index, date in enumerate(EXTENSION_WINDOWS):
            end = epoch(date)
            start = end - 7 * 24 * HOUR
            agg(client, f"agg_{index}_{repeat}", start, end, coin_id)
            if repeat == 1:
                client.get(f"market_{index}", f"/coins/{coin_id}/market_chart/range",
                           vs_currency="usd", interval="hourly", **{"from": start, "to": end})
        if repeat == 1:
            time.sleep(15)
    print("Historical repeat and clock requests complete", flush=True)


def extension_gaps(coin_id):
    client = Client(RAW / coin_id / "gaps", reserve_extension_call)
    for index, (first, last) in enumerate(EXTENSION_GAPS):
        agg(client, f"gap_{index}", epoch(first) - 4 * HOUR, epoch(last) + 4 * HOUR, coin_id)
    print("Centered gap controls complete", flush=True)


def pool_history(unit, step, aggregate, cutoff, max_pages):
    client = Client(RAW / f"pool_{step}")
    cursor = cutoff
    for index in range(max_pages):
        rows = pool(client, f"page_{index:03d}", unit, aggregate, before=cursor)
        if not rows:
            save(f"stop_{step}", {"reason": "empty", "cursor": cursor, "page": index})
            break
        earliest = min(row[0] for row in rows)
        if earliest > cursor:
            raise SystemExit("Pool page starts after its cursor")
        if earliest == cursor:
            # If the API repeated the terminal row on an inclusive cursor, step
            # one second earlier to test whether any deeper rows are accessible.
            if len(rows) != 1:
                raise SystemExit("Pool paging stalled with multiple rows")
            cursor -= 1
        else:
            cursor = earliest
    else:
        raise SystemExit("Pool paging reached the planned maximum")
    print(f"Pool sweep {step}s complete", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("live", "agg", "early", "checks", "gaps", "hour", "minute", "5m"))
    parser.add_argument("--cutoff")
    parser.add_argument("--coin-id", choices=AUDIT_COINS, default="solana")
    args = parser.parse_args()
    extension_modes = {"early": extension_early, "checks": extension_checks, "gaps": extension_gaps}
    if args.coin_id != "solana" and args.mode not in ("agg", *extension_modes):
        parser.error("BTC and ETH use aggregate, early, checks, or gaps mode only")
    if args.mode in extension_modes:
        if args.coin_id == "solana":
            parser.error("use audit_checks.py for SOL checks")
        if args.cutoff is not None:
            parser.error("historical check windows are fixed; do not supply a cutoff")
        extension_modes[args.mode](args.coin_id)
        return
    if args.coin_id != "solana" and args.cutoff != EXTENSION_CUTOFF:
        parser.error(f"T-A3-04 uses the fixed cutoff {EXTENSION_CUTOFF}")
    if args.mode == "live":
        live()
    elif args.mode == "agg":
        aggregate_history(epoch(args.cutoff), args.coin_id)
    else:
        unit, step, aggregate, max_pages = {
            "hour": ("hour", HOUR, 1, 14),
            "minute": ("minute", MINUTE, 1, 430),
            "5m": ("minute", 5 * MINUTE, 5, 90),
        }[args.mode]
        pool_history(unit, step, aggregate, epoch(args.cutoff), max_pages)


if __name__ == "__main__":
    main()
