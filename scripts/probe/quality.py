"""Series quality metrics. Bars: [ts_ms, o, h, l, c] or [ts_ms, o, h, l, c, v]."""
import datetime
def iso(ms): return datetime.datetime.utcfromtimestamp(ms/1000).strftime("%Y-%m-%dT%H:%M:%SZ") if ms is not None else None

def analyze(bars, step_s, jump=0.25):
    out={"bars_raw":len(bars)}
    out["sorted_ascending"]=all(bars[i][0]<=bars[i+1][0] for i in range(len(bars)-1))
    seen={}; dups=0
    for b in bars:
        if b[0] in seen: dups+=1
        seen[b[0]]=b
    u=[seen[k] for k in sorted(seen)]
    out["duplicates"]=dups; out["bars"]=len(u)
    out["first_ts"]=iso(u[0][0]) if u else None; out["last_ts"]=iso(u[-1][0]) if u else None
    step=step_s*1000; missing=0; longest=0; lg_at=None; gaps=[]
    off=sum(1 for b in u if b[0]%step!=0); out["not_aligned_to_interval_utc"]=off
    for i in range(len(u)-1):
        d=u[i+1][0]-u[i][0]
        if d>step:
            m=d//step-1; missing+=m
            gaps.append((m,u[i][0]))
            if m>longest: longest=m; lg_at=u[i][0]
    out["missing"]=missing; out["longest_gap_bars"]=longest; out["longest_gap_after"]=iso(lg_at); out["gap_events"]=len(gaps)
    out["gaps_top5"]=[{"bars":m,"after":iso(t)} for m,t in sorted(gaps,reverse=True)[:5]]
    v=0; zv=0; jumps=0; mx=0
    for i,b in enumerate(u):
        o,h,l,c=b[1:5]
        if not (l<=min(o,c) and max(o,c)<=h) or min(o,h,l,c)<=0: v+=1
        if len(b)>5 and b[5]==0: zv+=1
        if i: 
            p=u[i-1][4]; ch=abs(b[1]/p-1) if p else 0; 
            r=abs(c/o-1) if o else 0
            mx=max(mx,ch)
            if ch>jump or r>jump: jumps+=1
    out["ohlc_violations"]=v; out["zero_volume"]=zv if (u and len(u[0])>5) else None
    out["bars_with_jump_gt_%d%%"%int(jump*100)]=jumps; out["max_open_vs_prev_close_gap"]=round(mx,4)
    out["flat_bars_o_eq_h_eq_l_eq_c"]=sum(1 for b in u if b[1]==b[2]==b[3]==b[4])
    return out, u
