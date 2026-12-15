// The paper capital the user types (PLAN_DIARY.md (f).2): plain dollars with at most two decimals, checked against the
// range the backend gives. Whole cents in micro-USD, as the backend stores it. Pure; no React imports.

export interface CapitalPolicy {
  minMicroUsd: number
  maxMicroUsd: number
}

const MICRO_PER_CENT = 10_000

/** "$1,000.00" (two decimals, thousands comma), the app's dollar format. */
export function formatUsd(microUsd: number): string {
  const cents = Math.round(microUsd / MICRO_PER_CENT)
  const whole = Math.floor(Math.abs(cents) / 100)
  const rest = String(Math.abs(cents) % 100).padStart(2, '0')
  return `${cents < 0 ? '-' : ''}$${whole.toLocaleString('en-US')}.${rest}`
}

/**
 * Typed text → micro-USD, or null when it is not a plain amount. Accepts "1000", "1,000", "1000.5", "$1,000.00".
 * Commas must group thousands; at most two decimals.
 */
export function parseUsdInput(text: string): number | null {
  const t = text.trim().replace(/^\$\s*/, '')
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{0,2})?$/.test(t)) return null
  const [whole, frac = ''] = t.replace(/,/g, '').split('.')
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  const micro = cents * MICRO_PER_CENT
  return Number.isSafeInteger(micro) ? micro : null
}

export type AmountCheck = { ok: true; microUsd: number } | { ok: false; error: string }

/** The field errors of (f).2, word for word. */
export function checkAmount(text: string, policy: CapitalPolicy): AmountCheck {
  if (text.trim() === '') return { error: 'Enter an amount.', ok: false }
  const micro = parseUsdInput(text)
  if (micro === null || micro <= 0) return { error: 'Enter an amount.', ok: false }
  if (micro < policy.minMicroUsd) return { error: `The least is ${formatUsd(policy.minMicroUsd)}.`, ok: false }
  if (micro > policy.maxMicroUsd) return { error: `The most is ${formatUsd(policy.maxMicroUsd)}.`, ok: false }
  return { microUsd: micro, ok: true }
}

export function rangeHelper(policy: CapitalPolicy): string {
  return `From ${formatUsd(policy.minMicroUsd)} to ${formatUsd(policy.maxMicroUsd)}.`
}
