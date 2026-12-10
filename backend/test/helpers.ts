import { env } from "cloudflare:test";
import { Validator } from "@cfworker/json-schema";
import { parse } from "yaml";
import { expect } from "vitest";
import specText from "../../contracts/openapi.yaml?raw";
import { createApp } from "../src/app.ts";
import { base58Encode, bytesEqual } from "../src/lib/encoding.ts";
import type { IngestDeps } from "../src/lib/ingest.ts";

export const H = 1_800_000_000; // an hour-aligned instant (500000 * 3600)
export const HOUR = 3600;

export const clock = { t: H + 600 };
export const app = createApp({ now: () => clock.t });

export async function call(path: string, init?: RequestInit) {
  const res = await app.request(path, init, env);
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { res, status: res.status, json, text };
}

export function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return call(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}

export async function resetDb() {
  for (const t of ["candle_revisions", "candles", "ingest_runs", "auth_nonces", "sessions", "challenge_attempts", "challenges", "ledger_events", "orders", "rate_limits"]) {
    await env.DB.prepare(`DELETE FROM ${t}`).run();
  }
  await env.DB.prepare("UPDATE upstream_state SET lease_until = 0, cooldown_until = 0, hour_bucket = 0, hour_count = 0").run();
  // signals is append-only; drop the guard triggers only inside tests that need an empty table
}

// ---- provider mocks ---------------------------------------------------------------------------
export function indexBody(closeStamps: number[], base = 100) {
  return closeStamps.map((t, i) => [t * 1000, base + i, base + i + 2, base + i - 1, base + i + 1]);
}
export function poolBody(openStamps: number[], base = 100) {
  return { data: { attributes: { ohlcv_list: openStamps.map((t, i) => [t, base + i, base + i + 2, base + i - 1, base + i + 1, 1000 + i]) } } };
}

export function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return handler(String(input), init ?? {});
  }) as typeof fetch;
  return { fn, calls };
}

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

export function ingestDeps(fetchFn: typeof fetch, now = () => clock.t): IngestDeps & { sleeps: number[] } {
  const sleeps: number[] = [];
  return { now, fetch: fetchFn, sleep: async (ms) => { sleeps.push(ms); }, sleeps };
}

// ---- auth helpers -----------------------------------------------------------------------------
export async function newWallet() {
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const raw = new Uint8Array((await crypto.subtle.exportKey("raw", kp.publicKey)) as ArrayBuffer);
  return {
    address: base58Encode(raw),
    async sign(bytes: Uint8Array) {
      return new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, kp.privateKey, bytes));
    },
  };
}
export const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
export { bytesEqual };

// ---- contract validation ----------------------------------------------------------------------
const spec: any = parse(specText);
function deref(node: any): any {
  if (node && node.$ref) {
    return node.$ref.replace(/^#\//, "").split("/").reduce((a: any, k: string) => a[k], spec);
  }
  return node;
}
/** Validate a response body against the schema `contracts/openapi.yaml` declares for path/method/status. */
export function assertContract(path: string, method: string, status: number, body: unknown) {
  const resp = deref(spec.paths[path]?.[method]?.responses?.[String(status)]);
  expect(resp, `contract declares ${method} ${path} ${status}`).toBeTruthy();
  const schema = resp.content?.["application/json"]?.schema;
  expect(schema, `contract has a JSON schema for ${method} ${path} ${status}`).toBeTruthy();
  const result = new Validator({ ...schema, components: spec.components }, "2020-12", false).validate(body);
  expect(result.valid, JSON.stringify(result.errors.slice(0, 3))).toBe(true);
}
