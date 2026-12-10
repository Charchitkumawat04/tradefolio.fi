"""Probe 4b: paginate pool OHLCV backwards with before_timestamp until empty/repeat/cap. Usage: p08_pool_ohlcv.py POOL LABEL tf:agg:cap [tf:agg:cap ...]"""
import sys,os,json,time
sys.path.insert(0,os.path.dirname(__file__))
import cg
pool,label=sys.argv[1],sys.argv[2]
for spec in sys.argv[3:]:
    tf,ag,cap=spec.split(":"); ag=int(ag); cap=int(cap)
    bars=[]; before=None; calls=0; stop="cap"; per=[]
    seen=set()
    while calls<cap:
        params={"aggregate":ag,"limit":1000,"currency":"usd"}
        if before: params["before_timestamp"]=before
        r=cg.get("/onchain/networks/solana/pools/%s/ohlcv/%s"%(pool,tf),params,tag="p08-%s-%s%d"%(label,tf,ag)); calls+=1
        if r["status"]!=200: stop="http_%d"%r["status"]; print(r["body"][:200]); break
        l=r["json"]["data"]["attributes"]["ohlcv_list"]; per.append(len(l))
        if not l: stop="empty"; break
        oldest=min(x[0] for x in l)
        if oldest in seen: stop="repeated_cursor"; break
        seen.add(oldest); bars+=l
        before=oldest   # before_timestamp semantics (exclusive vs inclusive) is measured via duplicate count
        if len(l)<1000 and False: pass
    name="p08_%s_%s%d.json"%(label,tf,ag)
    json.dump({"pool":pool,"tf":tf,"agg":ag,"calls":calls,"stop":stop,"per_call":per,"bars":bars},open(os.path.join(cg.RAW,name),"w"))
    ts=[b[0] for b in bars]
    print(tf,ag,"calls",calls,"stop",stop,"bars",len(bars),"min",min(ts) if ts else None,"max",max(ts) if ts else None,"per_call_first",per[:3],"last",per[-2:],flush=True)
print("calls total",cg.calls_used())
