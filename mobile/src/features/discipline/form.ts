// The My plan form: numbers kept as the text the user typed, parsed into a plan on every change. Pure.

import { EMPTY_PLAN, normalisePlan, type TradingPlan, usd } from './plan'

export const NUMBER_FIELDS = [
  'capitalUsd',
  'availableUsd',
  'monthlyTargetPct',
  'leverage',
  'marginPerTradeUsd',
  'stopLossPct',
  'takeProfitPct',
  'maxLossPerTradeUsd',
  'maxTradesPerDay',
] as const

export type NumberField = (typeof NUMBER_FIELDS)[number]

export type PlanForm = Omit<TradingPlan, NumberField> & Record<NumberField, string>

export type NumberKind = 'usd' | 'pct' | 'int'

export const FIELD_KIND: Record<NumberField, NumberKind> = {
  availableUsd: 'usd',
  capitalUsd: 'usd',
  leverage: 'int',
  marginPerTradeUsd: 'usd',
  maxLossPerTradeUsd: 'usd',
  maxTradesPerDay: 'int',
  monthlyTargetPct: 'pct',
  stopLossPct: 'pct',
  takeProfitPct: 'pct',
}

export type ReadResult = { ok: true; value: number | null } | { ok: false; error: string }

// One reading only (T-PD-08 B1): digits with one point, or thousands commas in groups of three. "1,50" (a decimal
// comma), "1..5", "1 000", signs and exponents are refused, never guessed.
const PLAIN = /^(\d+(\.\d*)?|\.\d+)$/
const GROUPED = /^\d{1,3}(,\d{3})+(\.\d*)?$/

/** '' → empty (null); a number that reads one way → its value; anything else → the error to show at the field. */
export function readNumber(s: string, kind?: NumberKind): ReadResult {
  const t = s.trim()
  if (t === '') return { ok: true, value: null }
  if (!PLAIN.test(t) && !GROUPED.test(t)) {
    const error = /^\d+,\d{1,2}$/.test(t)
      ? 'Use a point for cents, like 1.50.'
      : 'Use digits and one point, like 1,000.50.'
    return { error, ok: false }
  }
  const decimals = t.includes('.') ? t.length - t.indexOf('.') - 1 : 0
  if (kind === 'int' && decimals > 0) return { error: 'A whole number.', ok: false }
  if (kind === 'usd' && decimals > 2) return { error: 'Use whole cents, like 1.50.', ok: false }
  if (kind === 'pct' && decimals > 2) return { error: 'Use at most two decimals, like 1.25.', ok: false }
  return { ok: true, value: Number(t.replace(/,/g, '')) }
}

/** '' → null; "1,000.50" → 1000.5; anything that does not read one way → NaN (planProblems reports it). */
export function parseNumber(s: string, kind?: NumberKind): number | null {
  const r = readNumber(s, kind)
  return r.ok ? r.value : Number.NaN
}

/** The dollar amount a money field will be saved as, shown before saving: "1000.5" → "$1,000.50". */
export function normalisedUsd(s: string): string | null {
  const r = readNumber(s, 'usd')
  return r.ok && r.value !== null ? usd(r.value) : null
}

/** Field → why its text does not read as a number. Leverage is not asked for on Spot, so it is not checked there. */
export function formProblems(f: PlanForm): Partial<Record<NumberField, string>> {
  const out: Partial<Record<NumberField, string>> = {}
  for (const k of NUMBER_FIELDS) {
    if (k === 'leverage' && f.marginMode === 'spot') continue
    const r = readNumber(f[k], FIELD_KIND[k])
    if (!r.ok) out[k] = r.error
  }
  return out
}

export function formFromPlan(p: TradingPlan): PlanForm {
  const f = { ...p } as unknown as PlanForm
  for (const k of NUMBER_FIELDS) f[k] = p[k] === null ? '' : String(p[k])
  return f
}

export function planFromForm(f: PlanForm): TradingPlan {
  const p = { ...f } as unknown as TradingPlan
  for (const k of NUMBER_FIELDS) p[k] = parseNumber(f[k], FIELD_KIND[k])
  return p
}

/** Whether saving `next` would change nothing. With nothing saved, the empty plan counts as unchanged. */
export function samePlan(saved: TradingPlan | null, next: TradingPlan): boolean {
  const a = normalisePlan(saved ?? EMPTY_PLAN)
  const b = normalisePlan(next)
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))
}

function canonical(p: TradingPlan) {
  return {
    ...p,
    coins: Object.fromEntries(Object.entries(p.coins).sort(([x], [y]) => x.localeCompare(y))),
    rules: p.rules.map((r) => r.text),
  }
}
