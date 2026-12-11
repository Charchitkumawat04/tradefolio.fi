import { describe, expect, it } from "vitest";
import evidence from "../src/signals/evidence.generated.json";
import { indicatorContext } from "../src/signals/context.ts";
import { MARKETS } from "../src/lib/markets.ts";

// T-A4-13. Pins what the API publishes so the app formats it correctly; the locked evidence files are read, never changed.

const HOUR = 3600;
const ev = evidence as unknown as Record<string, any>;

describe("realized_vol_24h unit (finding 1)", () => {
  it("is the sample standard deviation of 24 hourly log returns, as a plain fraction, not annualised and not a percent", () => {
    // a deterministic hourly series: log returns alternate between +0.5% and -0.5%
    const bars = Array.from({ length: 200 }, (_, i) => {
      const c = Math.round(100_000_000 * Math.exp(0.005 * (i % 2 === 0 ? 0 : 1)));
      return { openTs: i * HOUR, closeTs: (i + 1) * HOUR, o: c, h: c + 1000, l: c - 1000, c, v: 1, valid: true };
    });
    const ctx = indicatorContext("ETH-USD-1H", bars as any, 150);
    const v = ctx.realized_vol_24h?.value;
    expect(v).toBeDefined();
    expect(v!).toBeGreaterThan(0.001);
    expect(v!).toBeLessThan(0.05); // ~0.005: a fraction per hour
  });

  it("published reference quantiles for every market are hourly fractions; annualising them gives tens of percent", () => {
    for (const m of MARKETS) {
      const q = ev[m.id]?.indicators?.realized_vol_24h?.quantiles as number[] | undefined;
      if (!q) continue;
      const median = q[Math.floor(q.length / 2)]!;
      expect(median, m.id).toBeLessThan(0.05); // a fraction per hour, so toFixed(0) of it is always "0"
      expect(Math.round(median)).toBe(0); // the bug: the app printed `${value.toFixed(0)}% annualised`
      const annualisedPct = median * Math.sqrt(24 * 365) * 100; // the app must show this
      expect(annualisedPct, m.id).toBeGreaterThan(10);
      expect(annualisedPct, m.id).toBeLessThan(150);
    }
  });
});

describe("past-trigger counts (finding 2)", () => {
  it("the band and the outcome count are different populations, so neither is a subset of the other", () => {
    const diffs = new Set<number>();
    for (const m of MARKETS) {
      for (const r of Object.values<any>(ev[m.id]?.rules ?? {})) {
        if (r.outcomes && r.forward_band) diffs.add(r.forward_band.n - r.outcomes.n);
      }
    }
    expect([...diffs].some((d) => d > 0)).toBe(true); // band larger than outcomes for some rule
    expect([...diffs].some((d) => d < 0)).toBe(true); // band smaller for others
  });

  it("the reported case: ETH R72 has 626 in the band and 627 outcome cases", () => {
    for (const id of ["R72-1", "R72-2"]) {
      expect(ev["ETH-USD-1H"].rules[id].outcomes.n).toBe(627);
      expect(ev["ETH-USD-1H"].rules[id].forward_band.n).toBe(626);
    }
  });
});
