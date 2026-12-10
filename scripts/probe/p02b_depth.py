"""Probe 2b: how far back does hourly aggregated SOL go? 30-day windows at several dates + a >31d hourly window to test cap."""
import sys, os, time, datetime
sys.path.insert(0, os.path.dirname(__file__))
import cg
def ts(y,m,d): return int(datetime.datetime(y,m,d,tzinfo=datetime.timezone.utc).timestamp())
D=86400
cases=[]
for y,m in [(2025,6),(2024,6),(2023,6),(2022,6),(2021,6),(2020,10),(2020,4)]:
    a=ts(y,m,1); cases.append(("ohlcr_h_%d%02d"%(y,m),"/coins/solana/ohlc/range",{"vs_currency":"usd","from":a,"to":a+30*D,"interval":"hourly"}))
cases.append(("ohlcr_h_90d","/coins/solana/ohlc/range",{"vs_currency":"usd","from":ts(2025,6,1),"to":ts(2025,6,1)+90*D,"interval":"hourly"}))
for y,m in [(2024,6),(2022,6),(2020,10)]:
    a=ts(y,m,1); cases.append(("mcr_h_%d%02d"%(y,m),"/coins/solana/market_chart/range",{"vs_currency":"usd","from":a,"to":a+30*D}))
for name,path,params in cases:
    r=cg.get(path,params,tag="p02b-"+name); cg.save_raw("p02b_%s.json"%name,r); j=r["json"]
    if isinstance(j,list): d="n=%d first=%s step=%s"%(len(j),j[0][0] if j else None,(j[1][0]-j[0][0])//1000 if len(j)>1 else None)
    elif isinstance(j,dict) and "prices" in j: p=j["prices"]; d="n=%d first=%s step=%s"%(len(p),p[0][0] if p else None,(p[1][0]-p[0][0])//1000 if len(p)>1 else None)
    else: d=r["body"][:220].decode("utf8","replace")
    print(name,r["status"],r["latency_ms"],"ms",d)
print("calls",cg.calls_used())
