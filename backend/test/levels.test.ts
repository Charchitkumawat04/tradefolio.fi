import { describe, expect, it } from "vitest";
import { orderLevels, pctToBp } from "../src/lib/levels.ts";
import { RULES } from "../src/signals/rules.ts";

// Exact rational half-up, computed independently of the implementation: round(n / d) = floor((2n + d) / 2d) for n, d > 0.
const halfUp = (close: bigint, factorBp: bigint) => (2n * close * factorBp + 10_000n) / 20_000n;

// mulberry32, seeded so a failure is reproducible
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("orderLevels (A05): exact integer levels, half-up", () => {
  it("regression: close 100000100, 1.5% target and 1% stop", () => {
    expect(orderLevels(100_000_100, 0.01, 0.015)).toEqual({ sl_price: 99_000_099, tp_price: 101_500_102 });
    // the float formula the job used before is one micro-USD off for the target
    expect(Math.round(100_000_100 * (1 + 0.015))).toBe(101_500_101);
  });

  it("matches exact rational half-up for every locked rule over randomized closes", () => {
    const next = rng(20261211);
    let checked = 0;
    for (let i = 0; i < 20_000; i++) {
      // closes from sub-dollar to far above any real price, log-spread so every magnitude is exercised
      const close = Math.max(1, Math.floor(Math.exp(next() * Math.log(1e13))));
      for (const r of RULES) {
        const slBp = BigInt(Math.round(r.sl * 10_000));
        const tpBp = BigInt(Math.round(r.tp * 10_000));
        const want = { sl_price: Number(halfUp(BigInt(close), 10_000n - slBp)), tp_price: Number(halfUp(BigInt(close), 10_000n + tpBp)) };
        const got = orderLevels(close, r.sl, r.tp);
        if (want.sl_price <= 0 || want.sl_price >= close || want.tp_price <= close) {
          expect(got, `close ${close} ${r.id} must be refused`).toBeNull();
        } else {
          expect(got, `close ${close} ${r.id}`).toEqual(want);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100_000);
  });

  it("halves round up, not to even or down", () => {
    // 300 x 1.015 = 304.5 -> 305 (half-to-even would give 304); 100 x 0.985 = 98.5 -> 99 (half-to-even would give 98)
    expect(orderLevels(300, 0.01, 0.015)?.tp_price).toBe(305);
    expect(orderLevels(100, 0.015, 0.01)?.sl_price).toBe(99);
  });

  it("refuses unusable input instead of rounding it", () => {
    expect(orderLevels(0, 0.01, 0.015)).toBeNull();
    expect(orderLevels(-5, 0.01, 0.015)).toBeNull();
    expect(orderLevels(1.5, 0.01, 0.015)).toBeNull();
    expect(orderLevels(Number.NaN, 0.01, 0.015)).toBeNull();
    expect(orderLevels(100_000_000, 0.0123456, 0.015)).toBeNull(); // not whole basis points
    expect(orderLevels(100_000_000, 0, 0.015)).toBeNull();
    expect(orderLevels(100_000_000, 1, 0.015)).toBeNull();
    expect(orderLevels(1, 0.01, 0.015)).toBeNull(); // stop rounds back up to the close: does not bracket
    expect(orderLevels(Number.MAX_SAFE_INTEGER, 0.01, 0.015)).toBeNull(); // target would exceed a safe integer
  });

  it("pctToBp accepts only whole basis points", () => {
    expect(pctToBp(0.015)).toBe(150);
    expect(pctToBp(0.03)).toBe(300);
    expect(pctToBp(0.0001)).toBe(1);
    expect(pctToBp(0.00005)).toBeNull();
    expect(pctToBp(Number.POSITIVE_INFINITY)).toBeNull();
  });
});
