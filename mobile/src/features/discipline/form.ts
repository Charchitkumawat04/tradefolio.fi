// The My plan form: numbers kept as the text the user typed, parsed into a plan on every change. Pure.

import { EMPTY_PLAN, normalisePlan, type TradingPlan } from './plan'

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

/** '' → null; "1,000.50" → 1000.5; anything else that is not a number → NaN (planProblems reports it). */
export function parseNumber(s: string): number | null {
  const t = s.replace(/[,\s]/g, '')
  if (t === '') return null
  if (!/^\d*\.?\d*$/.test(t) || t === '.') return Number.NaN
  return Number(t)
}

export function formFromPlan(p: TradingPlan): PlanForm {
  const f = { ...p } as unknown as PlanForm
  for (const k of NUMBER_FIELDS) f[k] = p[k] === null ? '' : String(p[k])
  return f
}

export function planFromForm(f: PlanForm): TradingPlan {
  const p = { ...f } as unknown as TradingPlan
  for (const k of NUMBER_FIELDS) p[k] = parseNumber(f[k])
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
