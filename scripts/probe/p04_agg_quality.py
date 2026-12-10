import sys,os,json
sys.path.insert(0,os.path.dirname(__file__))
import cg,quality
rows=json.load(open(os.path.join(cg.RAW,"p03_agg_ohlc_1h.json")))
res,u=quality.analyze(rows,3600)
print(json.dumps(res,indent=1))
mc=json.load(open(os.path.join(cg.RAW,"p03_agg_mc_1h.json")))
pr=[p for c in mc for p in c["prices"]]; vol=[p for c in mc for p in c["total_volumes"]]
print("mc prices",len(pr),"vols",len(vol))
ps={}; [ps.setdefault(t,v) for t,v in pr]
print("mc dup",len(pr)-len(ps), "first",quality.iso(min(ps)),"last",quality.iso(max(ps)))
# is ohlc-ts open or close? compare mc price at ts with ohlc open/close
import statistics
om={b[0]:b for b in u}
do=[];dc=[];dprev=[]
for t,p in ps.items():
    if t in om: do.append(abs(p/om[t][1]-1)); dc.append(abs(p/om[t][4]-1))
    if t-3600000 in om: dprev.append(abs(p/om[t-3600000][4]-1))
print("matches",len(do),"median |mc-open|",statistics.median(do),"median |mc-close|",statistics.median(dc),"median |mc(t)-close(t-1h)|",statistics.median(dprev))
vs=[v for t,v in vol]; print("vol sample",vol[:3],vol[-3:],"zeros",sum(1 for v in vs if v==0))
# monthly bar counts check ; non-aligned mc stamps
print("mc ts not on hour",sum(1 for t in ps if t%3600000))
