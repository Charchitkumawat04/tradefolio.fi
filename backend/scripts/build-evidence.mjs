// Compacts research/evidence/*.json into src/signals/evidence.generated.json for the Worker bundle.
// Drops past_triggers (large, not served on signal records). Run: node scripts/build-evidence.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = {};
for (const asset of ["sol", "btc", "eth"]) {
  const ev = JSON.parse(readFileSync(join(root, "research/evidence", `${asset}.json`), "utf8"));
  const ind = JSON.parse(readFileSync(join(root, "research/evidence", `${asset}.indicators.json`), "utf8"));
  const rules = {};
  for (const r of ev.rules) {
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
  out[ev.market_id] = { state: ev.state, strategy_version: ev.strategy_version, rules, indicators };
}
writeFileSync(join(root, "backend/src/signals/evidence.generated.json"), JSON.stringify(out));
console.log("wrote evidence.generated.json for", Object.keys(out).join(", "));
