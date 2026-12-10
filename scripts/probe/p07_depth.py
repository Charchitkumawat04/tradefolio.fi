"""Probe 4a: cheap existence probes (limit=1, before_timestamp=X) to locate pool OHLCV depth per timeframe. Orca SOL/USDC pool."""
import sys,os,json,datetime
sys.path.insert(0,os.path.dirname(__file__))
import cg
POOL="Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE"
def ts(y,m,d): return int(datetime.datetime(y,m,d,tzinfo=datetime.timezone.utc).timestamp())
dates=[(2026,11,1),(2026,9,1),(2026,6,1),(2026,5,1),(2026,1,1),(2025,6,1),(2025,1,1),(2024,1,1),(2023,1,1),(2022,6,1),(2022,1,1),(2021,6,1)]
tfs=[("minute",1),("minute",5),("minute",15),("hour",1),("hour",4),("day",1)]
res={}
for tf,ag in tfs:
    row=[]
    for d in dates:
        r=cg.get("/onchain/networks/solana/pools/%s/ohlcv/%s"%(POOL,tf),{"aggregate":ag,"limit":1,"before_timestamp":ts(*d)},tag="p07-depth")
        if r["status"]!=200: row.append((d,r["status"],r["body"][:100].decode("utf8","replace"))); 
        else:
            l=r["json"]["data"]["attributes"]["ohlcv_list"]; row.append((d,200,l[0][0] if l else None))
    res["%s%d"%(tf,ag)]=row
    print(tf,ag,[(("%d-%02d-%02d"%x[0]),x[1],datetime.datetime.utcfromtimestamp(x[2]).strftime("%Y-%m-%d %H:%M") if isinstance(x[2],int) else x[2]) for x in row])
json.dump(res,open(os.path.join(cg.RAW,"p07_depth.json"),"w"))
print("calls",cg.calls_used())
