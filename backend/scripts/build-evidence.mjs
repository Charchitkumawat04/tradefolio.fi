// Compacts research/evidence/*.json into src/signals/evidence.generated.json for the Worker bundle.
// Drops past_triggers (large, not served on signal records). Run: node scripts/build-evidence.mjs
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = {};
// PRE_FINAL allowlist (N06): this build refuses any artifact that is not PRE_FINAL or carries a grade other than these.
const PRE_FINAL_GRADES = ["NO_EDGE", "INSUFFICIENT_EVIDENCE"];
const markers = {};
const CODE = { TP: "T", SL: "S", TIMEOUT: "O", GAP: "G", UNRESOLVED: "U", NO_FILL: "N" };
for (const asset of ["sol", "btc", "eth"]) {
  const ev = JSON.parse(readFileSync(join(root, "research/evidence", `${asset}.json`), "utf8"));
  const ind = JSON.parse(readFileSync(join(root, "research/evidence", `${asset}.indicators.json`), "utf8"));
  const rules = {};
  const mk = {};
  for (const r of ev.rules) {
    // past-trigger markers, compact: first timestamp, hour deltas, one outcome letter each (timestamps and outcomes only)
    const pts = [...r.past_triggers].sort((a, b) => a.trigger_close_ts - b.trigger_close_ts);
    let prev = pts.length ? pts[0].trigger_close_ts : 0;
    const d = [];
    for (const p of pts) {
      const dt = p.trigger_close_ts - prev;
      if (dt % 3600 !== 0 || !(p.outcome in CODE)) throw new Error(`unexpected marker in ${asset} ${r.rule_id}`);
      d.push(dt / 3600);
      prev = p.trigger_close_ts;
    }
    mk[r.rule_id] = { t0: pts.length ? pts[0].trigger_close_ts : 0, d, o: pts.map((p) => CODE[p.outcome]).join("") };
    if (ev.state !== "PRE_FINAL" || !PRE_FINAL_GRADES.includes(r.evidence_grade)) {
      throw new Error(`refusing ${asset} ${r.rule_id}: state ${ev.state}, grade ${r.evidence_grade} is not allowed before a locked final run`);
    }
    rules[r.rule_id] = {
      evidence_grade: r.evidence_grade,
      grade_basis: r.grade_basis,
      setup_id: r.setup_id ?? null,
      outcomes: r.outcomes ?? null,
      outcome_period: r.outcome_period ?? null,
      forward_band: r.forward_band ?? null,
    };
  }
  const indicators = {};
  for (const [name, v] of Object.entries(ind.indicators)) indicators[name] = { n: v.n, quantiles: v.quantiles };
  const digests = ev.development_digests;
  markers[ev.market_id] = {
    dataset_digest: createHash("sha256").update(["train_1", "train_2", "train_3", "validation"].map((k) => digests[k]).join("|")).digest("hex"),
    rules: mk,
  };
  out[ev.market_id] = { state: ev.state, strategy_version: ev.strategy_version, rules, indicators };
}
writeFileSync(join(root, "backend/src/signals/evidence.generated.json"), JSON.stringify(out));
writeFileSync(join(root, "backend/src/research/markers.generated.json"), JSON.stringify(markers));
console.log("wrote evidence.generated.json for", Object.keys(out).join(", "));
