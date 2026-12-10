"""Probe 3b: pool info for top SOL/USDC pools + recent trades + first OHLCV shape probes."""
import sys,os,json
sys.path.insert(0,os.path.dirname(__file__))
import cg
POOLS={"orca":"Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE","raydium_clmm":"3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv","meteora":"5rCf1DM8LjKTw4YqhnoLcngyZYeNnQqztScTogYHAS6","raydium_v4":"58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2"}
for k,a in POOLS.items():
    r=cg.get("/onchain/networks/solana/pools/"+a,{"include":"base_token,quote_token,dex"},tag="p06-info-"+k); h=cg.save_raw("p06_info_%s.json"%k,r)
    at=r["json"]["data"]["attributes"]; rel=r["json"]["data"]["relationships"]
    print(k,r["status"],r["latency_ms"],h[:12],{x:at.get(x) for x in ("name","address","base_token_price_usd","quote_token_price_usd","reserve_in_usd","pool_created_at","fdv_usd")},"v24",at["volume_usd"]["h24"],"base",rel["base_token"]["data"]["id"],"quote",rel["quote_token"]["data"]["id"],"dex",rel["dex"]["data"]["id"],"txn24",at.get("transactions",{}).get("h24"))
r=cg.get("/onchain/networks/solana/pools/%s/trades"%POOLS["orca"],{},tag="p06-trades"); h=cg.save_raw("p06_trades_orca.json",r)
print("trades",r["status"],r["latency_ms"],h[:12],len(r["json"]["data"]),json.dumps(r["json"]["data"][0])[:600])
for tf,ag in (("hour",1),):
    r=cg.get("/onchain/networks/solana/pools/%s/ohlcv/%s"%(POOLS["orca"],tf),{"aggregate":ag,"limit":3},tag="p06-ohlcv-shape"); h=cg.save_raw("p06_ohlcv_shape.json",r)
    print(r["status"],json.dumps(r["json"])[:900])
r=cg.get("/onchain/networks/solana/pools/%s/ohlcv/hour"%POOLS["orca"],{"aggregate":1,"limit":5000},tag="p06-ohlcv-limit"); 
print("limit=5000 ->",r["status"], (len(r["json"]["data"]["attributes"]["ohlcv_list"]) if r["status"]==200 else r["body"][:250]))
print("calls",cg.calls_used())
