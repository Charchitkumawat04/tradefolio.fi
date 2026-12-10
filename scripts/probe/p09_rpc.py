"""Probe 9: Solana mainnet public RPC identity check (no CoinGecko calls, no key)."""
import json,urllib.request,time,datetime
RPC="https://api.mainnet-beta.solana.com"
ADDR={"wSOL mint":"So11111111111111111111111111111111111111112","USDC mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","Orca SOL/USDC pool":"Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE"}
def rpc(m,p):
    req=urllib.request.Request(RPC,json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}).encode(),{"content-type":"application/json"})
    t=time.time()
    with urllib.request.urlopen(req,timeout=30) as r: b=r.read()
    return json.loads(b),int((time.time()-t)*1000)
print("run",datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"))
for n,a in ADDR.items():
    j,ms=rpc("getAccountInfo",[a,{"encoding":"base64","commitment":"finalized","dataSlice":{"offset":0,"length":0}}])
    v=j.get("result",{}).get("value") if "result" in j else None
    print(n,a,"ms",ms,"slot",j.get("result",{}).get("context",{}).get("slot"),"exists",v is not None,"owner",v and v["owner"],"executable",v and v["executable"],"lamports",v and v["lamports"],"err",j.get("error"))
