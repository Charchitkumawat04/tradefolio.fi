// Shared helpers for the data scripts. Node >= 22.18 (runs erasable TypeScript natively).
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const OUT = join(ROOT, "data", "cache", "a4"); // git-ignored (data/cache/)
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

/** Read backend/.dev.vars. The values are never printed or logged. */
export function loadDevVars() {
  const vars = {};
  for (const line of readFileSync(join(ROOT, "backend", ".dev.vars"), "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  if (!vars.COINGECKO_API_KEY) throw new Error("backend/.dev.vars has no COINGECKO_API_KEY");
  return { key: vars.COINGECKO_API_KEY, base: (vars.COINGECKO_BASE_URL || "https://pro-api.coingecko.com/api/v3").replace(/\/+$/, "") };
}

/** GET with the key in the header only; bounded retry on 429/5xx/network. Returns parsed JSON. */
export async function cgGet(cfg, pathAndQuery, stats) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    stats.calls++;
    try {
      const res = await fetch(cfg.base + pathAndQuery, {
        headers: { "x-cg-pro-api-key": cfg.key, accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(30000),
      });
      stats.statuses[res.status] = (stats.statuses[res.status] ?? 0) + 1;
      if (res.ok) return await res.json();
      if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status} for ${pathAndQuery.split("?")[0]}`);
    } catch (e) {
      if (String(e.message).startsWith("HTTP ")) throw e;
      stats.networkErrors = (stats.networkErrors ?? 0) + 1;
    }
    await sleep(1000 * 2 ** attempt);
  }
  throw new Error(`gave up on ${pathAndQuery.split("?")[0]}`);
}
