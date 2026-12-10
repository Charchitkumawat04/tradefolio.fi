// The eight ADR 0002 rules as data, and their trigger logic on completed bars (mirrors research/src/policy.ts and
// research/src/simulation.ts decisionIndices). Indicators come from packages/engine only.
import { highestHigh, sma } from "./engine.ts";
import type { Bar } from "./engine.ts";

export const HOUR = 3600;
export const STRATEGY_VERSION = "adr0002-v1";
export const HORIZON_BARS = 24;
export const RESERVE_BARS = 26; // a family's reservation: 26 h (ADR 0002, ADR 0003 §2a)
export const COSTS = { feeBpsPerSide: 10, halfSpreadBps: 5, slippageBpsPerSide: 10 } as const; // base scenario

export type Family = "B24" | "B72" | "R72" | "R168";
export interface Rule { id: string; family: Family; kind: "BREAKOUT" | "RECLAIM"; window: number; sl: number; tp: number; name: string }

const families: readonly [Family, "BREAKOUT" | "RECLAIM", number, string][] = [
  ["B24", "BREAKOUT", 24, "24h breakout"],
  ["B72", "BREAKOUT", 72, "72h breakout"],
  ["R72", "RECLAIM", 72, "72h mean reclaim"],
  ["R168", "RECLAIM", 168, "168h mean reclaim"],
];
export const RULES: readonly Rule[] = families.flatMap(([family, kind, window, label]) => [
  { id: `${family}-1`, family, kind, window, sl: 0.01, tp: 0.015, name: `${label}, stop 1.0% / target 1.5%` },
  { id: `${family}-2`, family, kind, window, sl: 0.02, tp: 0.03, name: `${label}, stop 2.0% / target 3.0%` },
]);
export const FAMILIES: readonly Family[] = ["B24", "B72", "R72", "R168"];
export const familyOf = (ruleId: string) => ruleId.split("-")[0]!;
export const ruleFor = (family: Family) => RULES.find((r) => r.family === family)!;

/** `window + 1` consecutive, valid bars ending at `bars[index]`: any gap or flat/invalid bar breaks the window. */
export function contiguous(bars: readonly Bar[], index: number, window: number): boolean {
  if (index < window) return false;
  for (let i = index - window; i <= index; i++) {
    const b = bars[i]!;
    if (!b.valid) return false;
    if (i > index - window && b.openTs !== bars[i - 1]!.closeTs) return false;
  }
  return true;
}

/** True when the rule's exact condition holds on the completed bar `bars[index]`. -1 and -2 share the same condition. */
export function triggers(bars: readonly Bar[], index: number, rule: Pick<Rule, "kind" | "window">): boolean {
  if (!contiguous(bars, index, rule.window)) return false;
  const slice = bars.slice(index - rule.window, index + 1);
  const priors = rule.kind === "BREAKOUT" ? highestHigh(slice, rule.window, HOUR) : sma(slice, rule.window, HOUR);
  const prior = priors[rule.window - 1];
  const bar = slice[rule.window]!;
  if (prior == null || bar.c <= prior) return false;
  if (rule.kind === "RECLAIM" && !(slice[0]!.c < prior && slice[rule.window - 1]!.c <= prior)) return false;
  return true;
}
