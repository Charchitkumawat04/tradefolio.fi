"""Probe 2c: full-history hourly aggregated SOL OHLC (31d windows) and hourly market_chart (<=90d windows). Bounded; resumable."""
import sys, os, json, time, datetime
sys.path.insert(0, os.path.dirname(__file__))
import cg
D=86400
START=int(datetime.datetime(2020,4,9,tzinfo=datetime.timezone.utc).timestamp())
NOW=int(time.time())
def pull(path, win_days, extra, outname, kind):
    rows=[]; a=START; n=0
    while a<NOW:
        b=min(a+win_days*D,NOW)
        r=cg.get(path,dict(vs_currency="usd",**{"from":a,"to":b},**extra),tag="p03-"+kind); n+=1
        if r["status"]!=200: print("ERR",r["status"],r["body"][:150]); break
        j=r["json"]
        if kind=="ohlc": rows+=j
        else: rows.append({k:j[k] for k in ("prices","total_volumes","market_caps")})
        a=b
    json.dump(rows,open(os.path.join(cg.RAW,outname),"w"))
    return n
n1=pull("/coins/solana/ohlc/range",30,{"interval":"hourly"},"p03_agg_ohlc_1h.json","ohlc")
print("ohlc calls",n1)
n2=pull("/coins/solana/market_chart/range",85,{},"p03_agg_mc_1h.json","mc")
print("mc calls",n2, "total", cg.calls_used())
