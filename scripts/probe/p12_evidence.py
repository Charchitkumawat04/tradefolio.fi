"""Builds sanitized snippets (few rows, no headers/keys) and EVIDENCE_INDEX.md from data/raw."""
import sys,os,json,hashlib,glob
sys.path.insert(0,os.path.dirname(__file__))
import cg
EV=os.path.join(cg.ROOT,"docs","research","evidence"); os.makedirs(EV,exist_ok=True)
calls=[json.loads(l) for l in open(cg.CALL_LOG)]
def span(prefix):
    c=[x for x in calls if x["tag"].startswith(prefix)]
    if not c: return ("-","-",0,"-")
    sts=sorted(set(x["status"] for x in c)); lat=sorted(x["ms"] for x in c)
    return (c[0]["t"],c[-1]["t"],len(c),"%s / median %dms"%(",".join(map(str,sts)),lat[len(lat)//2]))
def trim(j,n=3):
    if isinstance(j,list): return j[:n]+(["..."]+j[-2:] if len(j)>n+2 else [])
    if isinstance(j,dict):
        o={}
        for k,v in j.items():
            if k in("bars",) or (isinstance(v,list) and len(v)>6 and not isinstance(v[0],dict)): o[k]=trim(v)
            elif k=="data" and isinstance(v,list): o[k]=trim(v,2)
            elif isinstance(v,dict): o[k]=trim(v)
            elif k=="ohlcv_list": o[k]=trim(v)
            else: o[k]=v
        return o
    return j
rows=[]
for f in sorted(glob.glob(os.path.join(cg.RAW,"p0*.json"))+glob.glob(os.path.join(cg.RAW,"p1*.json"))):
    b=open(f,"rb").read(); name=os.path.basename(f)
    if len(b)>5_000_000: pass
    try: j=json.loads(b)
    except Exception: continue
    t=trim(j)
    s=json.dumps(t)
    # pool ohlcv list nested one level deeper
    if isinstance(j,dict) and "data" in j and isinstance(j["data"],dict) and "attributes" in j["data"] and "ohlcv_list" in j["data"]["attributes"]:
        t=json.loads(json.dumps(j)); l=t["data"]["attributes"]["ohlcv_list"]; t["data"]["attributes"]["ohlcv_list"]=trim(l); s=json.dumps(t)
    sn=os.path.join(EV,name)
    open(sn,"w").write(json.dumps(json.loads(s),indent=1)[:6000])
    rows.append((name,hashlib.sha256(b).hexdigest(),len(b),os.path.relpath(sn,cg.ROOT)))
json.dump({r[0]:r[1] for r in rows},open(os.path.join(cg.ROOT,"docs","research","raw_sha256.json"),"w"),indent=1)
print(len(rows),"snippets")
