"""Shared bounded CoinGecko client for Gate 0 probes. Python 3.9, stdlib only.
Key is read from .env, sent only in the x-cg-pro-api-key header, never logged or saved."""
import hashlib, json, os, time, urllib.parse, urllib.request, urllib.error, datetime

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw")
CALL_LOG = os.path.join(RAW, "calls.jsonl")
CALL_BUDGET = 2000
RATE_HEADERS = ("x-ratelimit", "ratelimit", "retry-after", "cache-control", "age", "cf-cache-status", "x-cache")


def _load_env():
    env = {}
    with open(os.path.join(ROOT, ".env")) as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env

_ENV = _load_env()
_KEY = _ENV["COINGECKO_API_KEY"]
BASE = _ENV.get("COINGECKO_BASE_URL", "https://pro-api.coingecko.com/api/v3").rstrip("/")
_last = [0.0]
MIN_GAP = 0.8  # seconds between calls => <= 75/min, under the 100/min cap


def now_utc():
    return datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")


def calls_used():
    try:
        with open(CALL_LOG) as f:
            return sum(1 for _ in f)
    except FileNotFoundError:
        return 0


def get(path, params=None, tag="", retries=3):
    """Returns dict(status, latency_ms, headers(rate-related only), body(bytes), json, url_path)."""
    os.makedirs(RAW, exist_ok=True)
    if calls_used() >= CALL_BUDGET:
        raise RuntimeError("call budget exhausted")
    q = ("?" + urllib.parse.urlencode(params)) if params else ""
    url = BASE + path + q
    attempt = 0
    while True:
        wait = MIN_GAP - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(url, headers={"x-cg-pro-api-key": _KEY, "accept": "application/json"})
        t0 = time.time()
        status, body, hdrs = None, b"", {}
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                status, body, hdrs = r.status, r.read(), dict(r.headers)
        except urllib.error.HTTPError as e:
            status, body, hdrs = e.code, e.read(), dict(e.headers)
        except Exception as e:
            status, body = 0, str(type(e).__name__).encode()
        lat = int((time.time() - t0) * 1000)
        _last[0] = time.time()
        with open(CALL_LOG, "a") as f:
            f.write(json.dumps({"t": now_utc(), "path": path, "params": params or {}, "status": status, "ms": lat, "tag": tag}) + "\n")
        if (status == 429 or status >= 500 or status == 0) and attempt < retries:
            ra = hdrs.get("retry-after")
            time.sleep(float(ra) if ra and ra.isdigit() else 2 ** (attempt + 1) * 2)
            attempt += 1
            continue
        safe_h = {k.lower(): v for k, v in hdrs.items() if k.lower().startswith(RATE_HEADERS)}
        try:
            js = json.loads(body)
        except Exception:
            js = None
        return {"status": status, "latency_ms": lat, "headers": safe_h, "body": body, "json": js, "path": path, "params": params or {}}


def save_raw(name, resp):
    """Save raw body under data/raw (ignored) and return sha256."""
    os.makedirs(RAW, exist_ok=True)
    p = os.path.join(RAW, name)
    with open(p, "wb") as f:
        f.write(resp["body"])
    return hashlib.sha256(resp["body"]).hexdigest()


def sha(b):
    return hashlib.sha256(b).hexdigest()
