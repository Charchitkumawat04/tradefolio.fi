"""Probe 2a: exploratory shape/granularity probes for aggregated SOL. Saves raw; prints summary only."""
import sys, os, json, time
sys.path.insert(0, os.path.dirname(__file__))
import cg
NOW = int(time.time())
cases = [
 ("mc_d1",   "/coins/solana/market_chart", {"vs_currency":"usd","days":"1"}),
 ("mc_d7",   "/coins/solana/market_chart", {"vs_currency":"usd","days":"7"}),
 ("mc_d30",  "/coins/solana/market_chart", {"vs_currency":"usd","days":"30"}),
 ("mc_d90",  "/coins/solana/market_chart", {"vs_currency":"usd","days":"90"}),
 ("mc_d90h", "/coins/solana/market_chart", {"vs_currency":"usd","days":"90","interval":"hourly"}),
 ("mc_d365", "/coins/solana/market_chart", {"vs_currency":"usd","days":"365"}),
 ("mc_max",  "/coins/solana/market_chart", {"vs_currency":"usd","days":"max"}),
 ("mc_d2m5",  "/coins/solana/market_chart", {"vs_currency":"usd","days":"1","interval":"5m"}),
 ("mcr_5d",  "/coins/solana/market_chart/range", {"vs_currency":"usd","from":NOW-5*86400,"to":NOW}),
 ("mcr_60d", "/coins/solana/market_chart/range", {"vs_currency":"usd","from":NOW-60*86400,"to":NOW}),
 ("ohlc_1",  "/coins/solana/ohlc", {"vs_currency":"usd","days":"1"}),
 ("ohlc_7",  "/coins/solana/ohlc", {"vs_currency":"usd","days":"7"}),
 ("ohlc_30", "/coins/solana/ohlc", {"vs_currency":"usd","days":"30"}),
 ("ohlc_90", "/coins/solana/ohlc", {"vs_currency":"usd","days":"90"}),
 ("ohlc_max","/coins/solana/ohlc", {"vs_currency":"usd","days":"max"}),
 ("ohlc_30h","/coins/solana/ohlc", {"vs_currency":"usd","days":"30","interval":"hourly"}),
 ("ohlc_30d","/coins/solana/ohlc", {"vs_currency":"usd","days":"30","interval":"daily"}),
 ("ohlcr_5d","/coins/solana/ohlc/range", {"vs_currency":"usd","from":NOW-5*86400,"to":NOW,"interval":"hourly"}),
 ("ohlcr_30d","/coins/solana/ohlc/range", {"vs_currency":"usd","from":NOW-30*86400,"to":NOW,"interval":"hourly"}),
 ("ohlcr_30dd","/coins/solana/ohlc/range", {"vs_currency":"usd","from":NOW-30*86400,"to":NOW,"interval":"daily"}),
]
for name, path, params in cases:
    r = cg.get(path, params, tag="p02-"+name)
    cg.save_raw("p02_%s.json" % name, r)
    j = r["json"]
    desc = ""
    if isinstance(j, dict) and "prices" in j:
        p = j["prices"]; desc = "keys=%s n=%d first=%s last=%s" % (list(j.keys()), len(p), p[0][0] if p else None, p[-1][0] if p else None)
        if len(p) > 2: desc += " step0=%d" % ((p[1][0]-p[0][0])//1000)
    elif isinstance(j, list):
        desc = "list n=%d row=%s" % (len(j), j[0] if j else None)
        if len(j) > 2: desc += " step0=%d last=%s" % ((j[1][0]-j[0][0])//1000, j[-1][0])
    else:
        desc = (r["body"][:200]).decode("utf8", "replace")
    print(name, r["status"], r["latency_ms"], "ms", desc)
print("calls", cg.calls_used())
