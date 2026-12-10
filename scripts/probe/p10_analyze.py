"""Probe 5: data-quality per series, pool-vs-aggregated comparison, coverage.json. Reads data/raw only. No API calls."""
import sys,os,json,statistics,hashlib
sys.path.insert(0,os.path.dirname(__file__))
import cg,quality
RAW=cg.RAW; OUT=os.path.join(cg.ROOT,"docs","research")
def load_pool(label,tf,ag):
    p=os.path.join(RAW,"p08_%s_%s%d.json"%(label,tf,ag))
    if not os.path.exists(p): return None
    d=json.load(open(p)); rows=[[b[0]*1000]+b[1:] for b in d["bars"]]
    return d,rows
cov=[]
def add(source,instrument,interval,res,extra=None):
    e={"source":source,"instrument":instrument,"interval":interval}
    for k in ("first_ts","last_ts","bars","missing","duplicates","zero_volume","ohlc_violations"): e[k]=res[k]
    e.update({"longest_gap_bars":res["longest_gap_bars"],"longest_gap_after":res["longest_gap_after"],"flat_bars":res["flat_bars_o_eq_h_eq_l_eq_c"],"timestamp_semantics":None})
    if extra: e.update(extra)
    cov.append(e); return e
detail={}
# aggregated
rows=json.load(open(os.path.join(RAW,"p03_agg_ohlc_1h.json")))
res,agg=quality.analyze(rows,3600); detail["agg_ohlc_1h"]=res
add("coingecko:/coins/solana/ohlc/range?interval=hourly","solana (coin id, USD aggregated)","1h",res,{"timestamp_semantics":"close time of candle (docs + measured vs market_chart); volume column absent"})
# pool series
pools={}
for tf,ag,name,step in (("day",1,"1d",86400),("hour",4,"4h",14400),("hour",1,"1h",3600),("minute",15,"15m",900),("minute",5,"5m",300),("minute",1,"1m",60)):
    x=load_pool("orca",tf,ag)
    if not x: continue
    d,r=x; res,u=quality.analyze(r,step); res["pagination"]={"calls":d["calls"],"stop":d["stop"],"per_call":d["per_call"][:3]+["..."]+d["per_call"][-2:]}
    detail["orca_"+name]=res; pools[name]=u
    add("coingecko:/onchain/networks/solana/pools/{addr}/ohlcv","solana_Czfq3xZZ...fu44zE (Orca whirlpool SOL/USDC, USD)",name,res,{"timestamp_semantics":"candle OPEN time (UTC-aligned epoch seconds); descending order from API","pagination_calls":d["calls"],"pagination_stop":d["stop"]})
for lab,nm in (("raydium_clmm","Raydium CLMM SOL/USDC 3ucNos..."),("meteora","Meteora SOL/USDC 5rCf1D...")):
    x=load_pool(lab,"hour",1)
    if x:
        d,r=x; res,u=quality.analyze(r,3600); detail[lab+"_1h"]=res; pools[lab]=u
        add("coingecko:/onchain/networks/solana/pools/{addr}/ohlcv",nm+" (USD)","1h",res,{"timestamp_semantics":"candle OPEN time","pagination_calls":d["calls"],"pagination_stop":d["stop"]})
# comparison pool 1h vs agg 1h
cmp={}
if "1h" in pools:
    am={b[0]:b for b in agg}
    def diffs(shift):
        out=[];n=0
        for b in pools["1h"]:
            a=am.get(b[0]+shift)
            if a: out.append(abs(b[4]/a[4]-1)); n+=1
        return out
    for lab,shift in (("agg_close_ts==pool_open_ts (no shift)",0),("agg_ts==pool_open_ts+1h (agg stamps close)",3600000)):
        d=diffs(shift)
        if d:
            s=sorted(d); cmp[lab]={"n":len(d),"median_abs_close_diff":statistics.median(d),"p95":s[int(.95*len(s))-1],"p99":s[int(.99*len(s))-1],"max":s[-1]}
    # range comparison with shift: high-low overlap
    d=[]
    for b in pools["1h"]:
        a=am.get(b[0]+3600000)
        if a: d.append(abs((b[2]-b[3])/b[4]-(a[2]-a[3])/a[4]))
    if d: cmp["abs_diff_of_(high-low)/close_range_pct (shifted)"]={"n":len(d),"median":statistics.median(d)}
# daily compare: pool day bars open 00:00 UTC ; agg ohlc daily  not stored -> use hourly agg to rebuild day close
detail["pool_vs_agg_1h"]=cmp
for lab in ("raydium_clmm","meteora"):
    if lab in pools and "1h" in pools:
        o={b[0]:b for b in pools["1h"]}; d=[abs(b[4]/o[b[0]][4]-1) for b in pools[lab] if b[0] in o]
        if d: s2=sorted(d); detail["orca_vs_"+lab+"_1h_close"]={"n":len(d),"median":statistics.median(d),"p99":s2[int(.99*len(s2))-1],"max":s2[-1]}
# price jumps: close-to-close > 5% in 1h
if "1h" in pools:
    u=pools["1h"]; j=[(quality.iso(u[i][0]),round(u[i][4]/u[i-1][4]-1,4)) for i in range(1,len(u)) if abs(u[i][4]/u[i-1][4]-1)>0.05]
    detail["orca_1h_close_to_close_gt5pct"]=j[:10]
    # last bar still forming?
    detail["orca_1h_last_bar"]=quality.iso(u[-1][0])
    # volume semantics: pool vol vs agg rolling 24h? quote-currency USD per-bar: sum per day
    daily={}
    for b in u: daily[b[0]//86400000]=daily.get(b[0]//86400000,0)+b[5]
    ds=sorted(daily.items())[-8:-1]; detail["orca_1h_volume_usd_by_day_last7_complete"]=[(quality.iso(k*86400000)[:10],round(v)) for k,v in ds]
json.dump(cov,open(os.path.join(OUT,"coverage.json"),"w"),indent=1)
json.dump(detail,open(os.path.join(OUT,"quality_detail.json"),"w"),indent=1)
print(json.dumps(detail,indent=1)[:9000])
