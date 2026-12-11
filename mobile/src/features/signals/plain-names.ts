// Plain-English rule names (T-A5-12 item 10), derived only from the rule family or id the API already sends.
// The precise title the server sends ("72h mean reclaim, stop 1.0% / target 1.5%") stays as the secondary line on the
// detail screen; internal plan ids such as R72-1 are small mono text there, never a heading.

export interface RuleIds {
  rule_family?: string
  rule_id?: string
  rule_name?: string
}

interface ParsedRule {
  kind: 'breakout' | 'reclaim'
  hours: number
}

// B = breakout above the prior high; R (family) or M (rule id prefix) = reclaim of the mean.
function parseRule(s: RuleIds): ParsedRule | null {
  const m = /^([BRM])(\d{2,3})/.exec(s.rule_family ?? '') ?? /^([BRM])(\d{2,3})/.exec(s.rule_id ?? '')
  if (!m) return null
  return { hours: Number(m[2]), kind: m[1] === 'B' ? 'breakout' : 'reclaim' }
}

/** "Price moved back above its 72h average" / "Price broke above its 24h high". Falls back to the server's own name. */
export function plainRuleName(s: RuleIds): string {
  const r = parseRule(s)
  if (!r) return s.rule_name ?? s.rule_id ?? 'Rule triggered'
  return r.kind === 'reclaim'
    ? `Price moved back above its ${r.hours}h average`
    : `Price broke above its ${r.hours}h high`
}

/** The same idea as a noun, for lists and for where a paper order came from: "72h average reclaim". */
export function shortRuleName(s: RuleIds): string {
  const r = parseRule(s)
  if (!r) return s.rule_name ?? s.rule_id ?? 'Rule triggered'
  return r.kind === 'reclaim' ? `${r.hours}h average reclaim` : `${r.hours}h high breakout`
}

/**
 * The small line under the detail heading (T-A5-13 item 2): the rule only, plus its family code. The server's
 * `rule_name` ends in one plan's levels ("…, stop 1.0% / target 1.5%"), which would read as wrong under Plan 2, so only
 * the part before the first comma is kept; the levels stay in the plan sections.
 */
export function ruleSubtitle(s: RuleIds): { title: string | null; code: string | null } {
  const code = s.rule_family ?? /^([A-Z]+\d+)/.exec(s.rule_id ?? '')?.[1] ?? null
  const fromName = s.rule_name?.split(',')[0]?.trim()
  const title = fromName || (parseRule(s) ? shortRuleName(s) : null)
  return { code, title }
}

/** "R72-2" -> 2. The -1 and -2 variants of a rule are plan 1 and plan 2. */
export function planNumberOf(ruleId: string | undefined | null): number | null {
  const m = /-(\d+)$/.exec(ruleId ?? '')
  return m ? Number(m[1]) : null
}

/**
 * Where a paper order came from, read only from the order record (its setup id is "MARKET:RULE-PLAN", for example
 * "ETH-USD-1H:R72-1"). Returns null when the record does not say; nothing is guessed.
 */
export function orderOrigin(order: { market_id: string; setup_id?: string | null }): string | null {
  const ruleId = order.setup_id?.split(':')[1]
  if (!ruleId || !parseRule({ rule_id: ruleId })) return null
  const base = order.market_id.split('-')[0] ?? order.market_id
  const plan = planNumberOf(ruleId)
  return `${base} · ${shortRuleName({ rule_id: ruleId })}${plan ? ` · plan ${plan}` : ''}`
}
