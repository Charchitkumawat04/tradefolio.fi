"""Probe 4c/7: token-level OHLCV, empty-interval fill, currency=token, 12h aggregate, second timeframe, aggregated 1m (expected plan-restricted)."""
import sys,os,json
sys.path.insert(0,os.path.dirname(__file__))
import cg
P="Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE"; W="So11111111111111111111111111111111111111112"
o="/onchain/networks/solana/pools/%s/ohlcv/"%P
cases=[("token_ohlcv_1h","/onchain/networks/solana/tokens/%s/ohlcv/hour"%W,{"aggregate":1,"limit":1000}),
("token_ohlcv_1h_old","/onchain/networks/solana/tokens/%s/ohlcv/hour"%W,{"aggregate":1,"limit":5,"before_timestamp":1777600000}),
("pool_1s","%sminute"%o,{"aggregate":1,"limit":3,"currency":"usd"}),
("pool_second","%ssecond"%o,{"aggregate":1,"limit":3}),
("pool_12h","%shour"%o,{"aggregate":12,"limit":3}),
("pool_cur_token","%shour"%o,{"aggregate":1,"limit":3,"currency":"token"}),
("pool_include_empty","%sminute"%o,{"aggregate":1,"limit":5,"include_empty_intervals":"true"}),
("agg_mc_1m","/coins/solana/market_chart",{"vs_currency":"usd","days":"1","interval":"1m"}),
("agg_ohlc_d1_1","/coins/solana/ohlc",{"vs_currency":"usd","days":"1","interval":"hourly"}),
("coin_detail_sol_ids","/coins/solana",{"localization":"false","tickers":"false","community_data":"false","developer_data":"false"}),
]
for n,p,q in cases:
    r=cg.get(p,q,tag="p11-"+n); h=cg.save_raw("p11_%s.json"%n,r); j=r["json"]
    s=r["body"][:260].decode("utf8","replace") if r["status"]!=200 else ""
    if r["status"]==200 and "data" in (j or {}) and "attributes" in j["data"] and "ohlcv_list" in j["data"]["attributes"]:
        l=j["data"]["attributes"]["ohlcv_list"]; s="n=%d first=%s last=%s sample=%s meta=%s"%(len(l),l[0][0] if l else None,l[-1][0] if l else None,l[:2],json.dumps(j.get("meta"))[:160])
    elif r["status"]==200: s=json.dumps(j)[:120]
    print(n,r["status"],r["latency_ms"],"ms",h[:12],s)
print("calls",cg.calls_used())
