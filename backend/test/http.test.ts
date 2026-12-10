import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { app, call, post } from "./helpers.ts";

describe("http hardening", () => {
  it("CORS: configured origin allowed, others get no CORS headers, preflight honoured", async () => {
    const ok = await call("/health", { headers: { origin: "http://localhost:8081" } });
    expect(ok.res.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");
    const no = await call("/health", { headers: { origin: "https://evil.example" } });
    expect(no.res.headers.get("access-control-allow-origin")).toBeNull();
    const pre = await app.request("/v1/auth/challenge", { method: "OPTIONS", headers: { origin: "http://localhost:3000" } }, env);
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    const preBad = await app.request("/v1/auth/challenge", { method: "OPTIONS", headers: { origin: "https://evil.example" } }, env);
    expect(preBad.status).toBe(403);
  });

  it("request size limit: oversized body is 413 in the Error shape", async () => {
    const r = await post("/v1/auth/challenge", { address: "x".repeat(20_000) });
    expect(r.status).toBe(413);
    expect(r.json).toEqual({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." });
  });

  it("unknown route and unexpected failure return JSON errors without stack traces", async () => {
    const nf = await call("/nope");
    expect(nf.status).toBe(404);
    expect(nf.json).toEqual({ code: "NOT_FOUND", message: "No such route." });
    const broken = await app.request("/v1/signals", {}, { ...env, DB: { prepare() { throw new Error("secret stack detail"); } } } as any);
    expect(broken.status).toBe(500);
    const body = await broken.text();
    expect(JSON.parse(body)).toEqual({ code: "INTERNAL", message: "Internal error." });
    expect(body).not.toMatch(/stack|secret|at /);
  });

  it("B09: Vary: Origin on every response including denied preflights; nosniff on preflights", async () => {
    const plain = await call("/health");
    expect(plain.res.headers.get("vary")).toContain("Origin");
    const other = await call("/health", { headers: { origin: "https://evil.example" } });
    expect(other.res.headers.get("vary")).toContain("Origin");
    const nf = await call("/nope", { headers: { origin: "https://evil.example" } });
    expect(nf.res.headers.get("vary")).toContain("Origin");
    for (const origin of ["https://evil.example", "http://localhost:3000"]) {
      const pre = await app.request("/v1/auth/challenge", { method: "OPTIONS", headers: { origin } }, env);
      expect(pre.headers.get("vary")).toContain("Origin");
      expect(pre.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });
});
