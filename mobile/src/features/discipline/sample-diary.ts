// Development only (used by the dev-only check preview): sample diary entries so the Diary tab, an entry and the 20-trade
// summary can be looked at while no signal is current. Every sample is marked by its id prefix and signal id, has no
// order on the server, and is removed by removeSamples(). Never imported by a release screen.

import { preTradeCheck } from './check'
import { buildEntry, type DiaryEntry } from './diary'
import type { PlanVersion } from './plan'
import { limitsForToday } from './plan'

export const SAMPLE_PREFIX = 'sample-'

/** 21 sample trades over the last 21 days: 20 closed with a plan, then one still open. Results are made up. */
export function sampleEntries(
  v: PlanVersion,
  nowSec: number,
  tz: number,
  journey: number,
  wallet: string,
): DiaryEntry[] {
  const limits = limitsForToday([v], nowSec, tz)
  if (!limits) return []
  // Size in dollars and result in cents for each trade: a fixed pattern, so the screens can be compared run to run.
  const pattern: [number, number][] = [
    [500, 420],
    [500, -510],
    [1000, 830],
    [500, -505],
    [500, 960],
    [500, -498],
    [1000, -1010],
    [500, 415],
    [500, 870],
    [500, -502],
    [500, 405],
    [1000, 1640],
    [500, -507],
    [500, 880],
    [500, -495],
    [500, 410],
    [1000, -1003],
    [500, 925],
    [500, -500],
    [500, 430],
    [500, 0],
  ]
  return pattern.map(([size, cents], i) => {
    const at = nowSec - (pattern.length - i) * 86_400
    const ticked = v.plan.rules.filter((_, k) => (i + k) % 7 !== 3).map((r) => r.id)
    const check = preTradeCheck({
      asset: (['SOL', 'BTC', 'ETH'] as const)[i % 3],
      limits,
      nowSec: at,
      plan: v.plan,
      sizeUsd: size,
      stopPct: 0.01,
      tickedRuleIds: ticked,
      tradesToday: 0,
      tz,
    })
    const e = buildEntry({
      claim: 'Price moved back above its 72h average',
      confirmedBreak: check.outcome === 'breaks',
      id: `${SAMPLE_PREFIX}${i + 1}`,
      journey,
      nowSec: at,
      planVersion: v.version,
      reasoning: i % 2 ? 'Reclaim held on the retest.' : 'Volume rose into the close.',
      rows: check.rows,
      rules: check.rules,
      signal: { id: `${SAMPLE_PREFIX}signal`, market_id: `${(['SOL', 'BTC', 'ETH'] as const)[i % 3]}-USD-1H` },
      sizeUsd: size,
      wallet,
    })
    const last = i === pattern.length - 1
    return {
      ...e,
      orderStatus: last ? 'OPEN' : 'CLOSED',
      result: last
        ? null
        : { closedTs: at + 4 * 3600, exitReason: cents > 0 ? 'TP' : 'SL', pnlMicro: cents * 10_000, status: 'CLOSED' },
      state: 'placed',
    }
  })
}
