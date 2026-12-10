"""Probe 1: /ping and /key (run before and after). Usage: p01_key.py before|after"""
import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
import cg
label = sys.argv[1] if len(sys.argv) > 1 else "before"
out = {}
for p in ("/ping", "/key"):
    r = cg.get(p, tag="p01-" + label)
    h = cg.save_raw("p01_%s_%s.json" % (p.strip("/"), label), r)
    out[p] = {"status": r["status"], "ms": r["latency_ms"], "sha256": h, "headers": r["headers"], "json": r["json"]}
print(cg.now_utc(), json.dumps(out, indent=1))
print("calls logged:", cg.calls_used())
