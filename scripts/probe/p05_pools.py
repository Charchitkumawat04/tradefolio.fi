"""Probe 3: on-chain Solana pool discovery for wSOL; also network info, token info, token price, trending/new pools, search."""
import sys,os,json
sys.path.insert(0,os.path.dirname(__file__))
import cg
WSOL="So11111111111111111111111111111111111111112"; USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
cases=[
 ("tok_pools","/onchain/networks/solana/tokens/%s/pools"%WSOL,{"page":"1","sort":"h24_volume_usd_liquidity_desc"}),
 ("tok_pools_p2","/onchain/networks/solana/tokens/%s/pools"%WSOL,{"page":"2"}),
 ("tok_info","/onchain/networks/solana/tokens/%s"%WSOL,{}),
 ("tok_price","/onchain/simple/networks/solana/token_price/%s,%s"%(WSOL,USDC),{}),
 ("search","/onchain/search/pools",{"query":"SOL USDC","network":"solana"}),
 ("top_pools","/onchain/networks/solana/pools",{"page":"1"}),
 ("trending","/onchain/networks/solana/trending_pools",{}),
 ("new_pools","/onchain/networks/solana/new_pools",{}),
]
for name,path,params in cases:
    r=cg.get(path,params,tag="p05-"+name); h=cg.save_raw("p05_%s.json"%name,r)
    j=r["json"]; print("==",name,r["status"],r["latency_ms"],"ms",h[:12])
    if r["status"]!=200: print(r["body"][:250]); continue
    d=j.get("data")
    if isinstance(d,list):
        for x in d[:6]:
            a=x["attributes"]; print(" ",x["id"],a.get("name"),"liq",a.get("reserve_in_usd"),"v24",(a.get("volume_usd") or {}).get("h24"),"created",a.get("pool_created_at"),"dex",x["relationships"]["dex"]["data"]["id"])
    else: print(" ",json.dumps(d)[:400])
print("calls",cg.calls_used())
