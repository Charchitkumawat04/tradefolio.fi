// The diary (T-PD-01 P3, PLAN_DIARY.md part (d)). Each paper trade is labelled twice and separately: process, computed
// from the checks made at entry and never from the result; and result, profit or loss after costs once it closes. Pure.

import type { EvidenceGrade, Order, OrderStatus } from '@/features/data/api'
import type { AssetId } from '@/features/local/local-store'

import { signedMicroUsd } from '@/features/paper/paper-format'

import { breakListOf, type CheckRow, type RuleTick } from './check'
import { mulDivRound } from './plan'

export interface DiaryResult {
  status: 'CLOSED' | 'CANCELLED'
  /** Profit or loss after costs, micro-USD; null for an order that never filled. */
  pnlMicro: number | null
  closedTs: number | null
  exitReason: string | null
}

export interface DiaryEntry {
  id: string
  /** The journey this trade belongs to (kill switch): 1 until the user ends a journey and starts again. */
  journey: number
  wallet: string
  /** Unix seconds, when the order was sent. */
  createdTs: number
  signalId: string
  asset: AssetId
  /** The signal's sentence, e.g. "Price broke above its 24h high". */
  claim: string
  sizeUsd: number
  /** The plan version in force; null when no plan was saved (not judged). */
  planVersion: number | null
  /** The four rows as they were at the tap. Empty without a plan. */
  rows: CheckRow[]
  /** The rules and their ticks as they were at the tap. */
  rules: RuleTick[]
  confirmedBreak: boolean
  /** "Why this trade?", as typed. Never edited after the order is placed. */
  reasoning: string
  /** The signal's evidence grade when the trade was placed (T-PD-08 B4); absent on entries written before it. */
  grade?: EvidenceGrade | null
  /**
   * sending: the send has started. placed: the server returned the order. unknown: sent, answer lost (the saved order
   * waits for "Check order"). not_placed: refused; nothing exists, and it is not shown.
   */
  state: 'sending' | 'placed' | 'unknown' | 'not_placed'
  orderId: string | null
  orderStatus: OrderStatus | null
  /** The idempotency key of an unconfirmed send, to match it when "Check order" finds the order. */
  key: string | null
  /** The order was seen filled at least once (T-PD-08 A4: a filled order cancelled later still counts today). */
  filled?: boolean
  result: DiaryResult | null
  /** T-PD-28: long or short, as sent; absent on entries written before it (they were long). */
  side?: 'long' | 'short'
  /** T-PD-28: the leverage sent; absent means 1×. `sizeUsd` is then the position size (margin × leverage). */
  leverage?: number
}

/**
 * T-PD-28 A.7: "Long 3×", "Short 2×". The server's order wins when it says (T-PD-27 §A.8); else what the entry was sent
 * with; else, for an older order, its direction at 1×.
 */
export function entryPosition(
  e: Pick<DiaryEntry, 'side' | 'leverage'>,
  o?: Pick<Order, 'direction' | 'side' | 'leverage'> | null,
): string {
  const side = o?.side ?? e.side ?? (o?.direction === 'SHORT' ? 'short' : 'long')
  const leverage = o?.leverage ?? e.leverage ?? 1
  return `${side === 'short' ? 'Short' : 'Long'} ${leverage}×`
}

/**
 * The entries of one journey. The score, the four cells and the summaries are computed on the current journey; earlier
 * journeys stay readable through the same functions. Entries written before journeys existed belong to journey 1.
 */
export function forJourney(entries: DiaryEntry[], journey: number): DiaryEntry[] {
  return entries.filter((e) => (e.journey ?? 1) === journey)
}

export type ProcessLabel = 'followed' | 'broke' | 'no_plan'

export const PROCESS_TEXT: Record<ProcessLabel, string> = {
  broke: 'Broke the plan',
  followed: 'Followed the plan',
  no_plan: 'No plan at the time',
}

/** From the checks only. A result never changes it. */
export function processLabel(e: DiaryEntry): ProcessLabel {
  if (e.planVersion === null) return 'no_plan'
  return e.rows.some((r) => r.state !== 'pass') || e.rules.some((r) => !r.ticked) ? 'broke' : 'followed'
}

export function entryBreakList(e: DiaryEntry): string {
  return breakListOf(e.rows, e.rules, 'missed')
}

/** Shown in the list and on the entry: "Open", "+$4.20 after costs", ... */
export function resultText(e: DiaryEntry): string {
  if (e.result?.status === 'CANCELLED' || e.orderStatus === 'CANCELLED') return 'Cancelled before it filled'
  if (e.result?.status === 'CLOSED' && e.result.pnlMicro !== null) {
    // From the ledger's integer micro-USD, rounded once (T-PD-08 B2).
    return `${signedMicroUsd(e.result.pnlMicro)} after costs`
  }
  if (e.state === 'unknown' || e.state === 'sending') return 'Waiting for the order’s answer'
  if (e.orderStatus === 'PENDING') return 'Waiting to fill'
  return 'Open'
}

const isPlaced = (e: DiaryEntry) => e.state === 'placed'
const isClosed = (e: DiaryEntry) => isPlaced(e) && e.result?.status === 'CLOSED' && e.result.pnlMicro !== null
const profit = (e: DiaryEntry) => (e.result?.pnlMicro ?? 0) > 0

/** Closed trades with a plan, in close order. */
function judgedClosed(entries: DiaryEntry[]): DiaryEntry[] {
  return entries
    .filter((e) => isClosed(e) && processLabel(e) !== 'no_plan')
    .sort((a, b) => (a.result!.closedTs ?? 0) - (b.result!.closedTs ?? 0) || a.createdTs - b.createdTs)
}

export interface FourCell {
  followedProfit: number
  followedLoss: number
  brokeProfit: number
  brokeLoss: number
}

/** Closed trades with a plan, by process and result. "Profit" is above $0.00 after costs; anything else is "Loss". */
export function fourCell(entries: DiaryEntry[]): FourCell {
  const c: FourCell = { brokeLoss: 0, brokeProfit: 0, followedLoss: 0, followedProfit: 0 }
  for (const e of judgedClosed(entries)) {
    const f = processLabel(e) === 'followed'
    c[f ? (profit(e) ? 'followedProfit' : 'followedLoss') : profit(e) ? 'brokeProfit' : 'brokeLoss'] += 1
  }
  return c
}

/** The share of closed trades with a plan that followed it. */
export function processScore(entries: DiaryEntry[]): { closed: number; followed: number; share: number | null } {
  const list = judgedClosed(entries)
  const followed = list.filter((e) => processLabel(e) === 'followed').length
  return { closed: list.length, followed, share: list.length ? followed / list.length : null }
}

/** (d).1: under 5 closed trades the figure is the count, from 5 the per cent with the count under it. */
export function scoreView(s: { closed: number; followed: number; share: number | null }): {
  figure: string | null
  line: string
} {
  if (s.closed === 0) return { figure: null, line: 'No closed trades yet.' }
  if (s.closed < 5) return { figure: `${s.followed} of ${s.closed}`, line: 'closed trades followed the plan.' }
  return {
    figure: `${mulDivRound(s.followed, 100, s.closed)}%`,
    line: `${s.followed} of ${s.closed} closed trades followed the plan.`,
  }
}

/** Trades placed without a plan (not counted), for the line under the grid. Cancelled-before-fill ones are left out. */
export function noPlanCount(entries: DiaryEntry[]): number {
  return entries.filter((e) => isPlaced(e) && processLabel(e) === 'no_plan' && e.orderStatus !== 'CANCELLED').length
}

export const BLOCK = 20

export function summaryProgress(closedWithPlan: number): string {
  const next = (Math.floor(closedWithPlan / BLOCK) + 1) * BLOCK
  const left = next - closedWithPlan
  return `Next summary: ${left} more ${left === 1 ? 'close' : 'closes'}`
}

export interface BreakSummary {
  /** 1-based positions among closed trades with a plan, e.g. 1 to 20. */
  from: number
  to: number
  /** Unix seconds of the first and last order placed in the block. */
  firstTs: number
  lastTs: number
  followed: number
  cells: FourCell
  /** Each check broken at least once, most often first; ties Size, My hours, then rules by number. */
  breaks: { label: string; times: number }[]
  /** Sum of the results after costs, micro-USD. */
  resultMicro: number
  /** T-PD-28: the positions in the block ("Long 3×"), most first; ties long before short, then lower leverage. */
  positions: { label: string; times: number }[]
}

/** "Long 1× 12 · Short 3× 5". */
export const positionsLine = (p: { label: string; times: number }[]): string =>
  p.map((x) => `${x.label} ${x.times}`).join(' · ')

/** T-PD-28: a diary list row's title, "SOL · Long 3× · 4 Dec, 14:00". */
export const tradeTitle = (e: Pick<DiaryEntry, 'asset' | 'side' | 'leverage'>, when: string): string =>
  `${e.asset} · ${entryPosition(e)} · ${when}`

function positionTally(block: DiaryEntry[]): { label: string; times: number }[] {
  const t = new Map<string, { label: string; times: number; short: number; lev: number }>()
  for (const e of block) {
    const label = entryPosition(e)
    const x = t.get(label) ?? { label, lev: e.leverage ?? 1, short: e.side === 'short' ? 1 : 0, times: 0 }
    x.times += 1
    t.set(label, x)
  }
  return [...t.values()]
    .sort((a, b) => b.times - a.times || a.short - b.short || a.lev - b.lev)
    .map(({ label, times }) => ({ label, times }))
}

const ruleLabel = (r: RuleTick) => `Rule ${r.n}: ${/[.!?]$/.test(r.text) ? r.text : `${r.text}.`}`

/** One summary per complete block of 20 closed trades with a plan. Counted on the phone, no model call (criterion 9). */
export function breakSummaries(entries: DiaryEntry[]): BreakSummary[] {
  const list = judgedClosed(entries)
  const out: BreakSummary[] = []
  for (let start = 0; start + BLOCK <= list.length; start += BLOCK) {
    const block = list.slice(start, start + BLOCK)
    const tally = new Map<string, { label: string; times: number; rank: number }>()
    // A later entry's wording and number replace an earlier one's for the same key (T-PD-08 B11).
    const add = (key: string, label: string, rank: number) => {
      const t = tally.get(key) ?? { label, rank, times: 0 }
      t.times += 1
      t.label = label
      t.rank = rank
      tally.set(key, t)
    }
    for (const e of block) {
      for (const r of e.rows) {
        if (r.state === 'pass') continue
        if (r.id === 'size') add('size', 'Size', 0)
        else if (r.id === 'hours') add('hours', 'My hours', 1)
      }
      // By the rule's stable id, so a reworded or renumbered rule stays one line.
      for (const r of e.rules) if (!r.ticked) add(`rule:${r.id}`, ruleLabel(r), 2 + r.n)
    }
    const breaks = [...tally.values()]
      .sort((a, b) => b.times - a.times || a.rank - b.rank)
      .map(({ label, times }) => ({ label, times }))
    const placedTimes = block.map((e) => e.createdTs)
    out.push({
      breaks,
      cells: fourCell(block),
      firstTs: Math.min(...placedTimes),
      followed: block.filter((e) => processLabel(e) === 'followed').length,
      from: start + 1,
      lastTs: Math.max(...placedTimes),
      positions: positionTally(block),
      resultMicro: block.reduce((s, e) => s + (e.result?.pnlMicro ?? 0), 0),
      to: start + BLOCK,
    })
  }
  return out
}

// ---- summaries and earlier journeys (T-PD-08 B8) -----------------------------------------------------------------------

/** A summary block's key within one wallet: its journey and its first trade. */
export const blockKey = (journey: number, from: number) => `${journey}:${from}`

/** The blocks of this journey not yet opened. Each is marked seen only when it is itself opened. */
export function unopenedBlocks(blocks: BreakSummary[], journey: number, seen: readonly string[]): BreakSummary[] {
  return blocks.filter((b) => !seen.includes(blockKey(journey, b.from)))
}

export interface EarlierJourney {
  journey: number
  /** From the server's journey list; null when it is not known on this phone. */
  capitalMicro: number | null
  finalEquityMicro: number | null
  /** This journey's own count from the diary on this phone. */
  followed: number
  closed: number
}

/** Journeys before the current one, newest first: the server's record joined with this phone's diary. Read-only. */
export function earlierJourneys(
  entries: DiaryEntry[],
  current: number,
  server: readonly { journey: number; capitalMicroUsd: number; finalEquityMicroUsd: number }[] = [],
): EarlierJourney[] {
  const numbers = new Set<number>()
  for (const j of server) if (j.journey < current) numbers.add(j.journey)
  for (const e of entries) if ((e.journey ?? 1) < current) numbers.add(e.journey ?? 1)
  return [...numbers]
    .sort((a, b) => b - a)
    .map((journey) => {
      const s = server.find((j) => j.journey === journey)
      const score = processScore(forJourney(entries, journey))
      return {
        capitalMicro: s?.capitalMicroUsd ?? null,
        closed: score.closed,
        finalEquityMicro: s?.finalEquityMicroUsd ?? null,
        followed: score.followed,
        journey,
      }
    })
}

/**
 * (d).2 after T-PD-08 B4: the entry leads with two separate rows, Process ("Followed the plan") and Result (after
 * costs); a trade is never called good or bad. This is the one line under them: what broke, or null.
 */
export function entryNote(e: DiaryEntry): string | null {
  return processLabel(e) === 'broke' ? `${entryBreakList(e)}.` : null
}

type OrderView = Pick<Order, 'id' | 'status'> &
  Partial<
    Pick<
      Order,
      'exit_ts' | 'exit_reason' | 'pnl_micro_usd' | 'entry_ts' | 'created_ts' | 'market_id' | 'notional_micro_usd'
    >
  >

/**
 * T-PD-08 A6: the keys of this wallet's sends that are still waiting for their answer (sending or unknown, no order id),
 * to look up by key after a restart. An entry is never matched to an order by closeness in time or size.
 */
export function keysToReconcile(entries: DiaryEntry[], wallet: string): string[] {
  return entries
    .filter((e) => e.wallet === wallet && !e.orderId && !!e.key && (e.state === 'sending' || e.state === 'unknown'))
    .map((e) => e.key as string)
}

/** The entry with what the server now says about its order. */
export function applyOrder(e: DiaryEntry, o: OrderView): DiaryEntry {
  // Filled: seen filled before (flag or an earlier open/closed status), or filled in this answer. It changes only with
  // the status, so it never needs its own write.
  const filled =
    !!e.filled ||
    e.orderStatus === 'OPEN' ||
    e.orderStatus === 'CLOSED' ||
    (o.entry_ts ?? null) !== null ||
    o.status === 'OPEN' ||
    o.status === 'CLOSED'
  // The key stays: it is the exact receipt this entry was sent with (T-PD-08 A6).
  const base: DiaryEntry = { ...e, filled, orderId: o.id, orderStatus: o.status, state: 'placed' }
  if (o.status === 'CLOSED') {
    return {
      ...base,
      result: {
        closedTs: o.exit_ts ?? null,
        exitReason: o.exit_reason ?? null,
        pnlMicro: o.pnl_micro_usd ?? null,
        status: 'CLOSED',
      },
    }
  }
  if (o.status === 'CANCELLED') {
    return { ...base, result: { closedTs: o.exit_ts ?? null, exitReason: null, pnlMicro: null, status: 'CANCELLED' } }
  }
  return { ...base, result: null }
}

const sameResult = (a: DiaryResult | null, b: DiaryResult | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.status === b.status &&
    a.pnlMicro === b.pnlMicro &&
    a.closedTs === b.closedTs &&
    a.exitReason === b.exitReason)

/**
 * Entries brought up to date with the server's orders. Returns the same array when nothing changed (so the store does
 * not write). `found` is a receipt looked up by key ("Check order", or the lookup after a restart): it settles only the
 * entry holding that exact key. Nothing else ever links an entry to an order (T-PD-08 A6).
 */
export function syncEntries(
  entries: DiaryEntry[],
  orders: OrderView[],
  found?: { key: string; order: OrderView },
): DiaryEntry[] {
  const byId = new Map(orders.map((o) => [o.id, o]))
  let changed = false
  const next = entries.map((e) => {
    let o = e.orderId ? byId.get(e.orderId) : undefined
    if (!o && found && e.key === found.key && !e.orderId) o = found.order
    if (!o) return e
    const u = applyOrder(e, o)
    if (
      u.state === e.state &&
      u.orderId === e.orderId &&
      u.orderStatus === e.orderStatus &&
      u.key === e.key &&
      sameResult(u.result, e.result)
    ) {
      return e
    }
    changed = true
    return u
  })
  return changed ? next : entries
}

/** The entry written at the tap, before the order is sent (state "sending"). */
export function buildEntry(a: {
  id: string
  journey: number
  wallet: string
  nowSec: number
  signal: { id: string; market_id: string; side?: 'long' | 'short'; leverage?: number }
  claim: string
  sizeUsd: number
  planVersion: number | null
  rows: CheckRow[]
  rules: RuleTick[]
  confirmedBreak: boolean
  reasoning: string
  /** The signal's grade at the tap. */
  grade?: EvidenceGrade | null
  /** T-PD-08 A6: the idempotency key the order will be sent with, saved here before the POST. */
  key?: string | null
}): DiaryEntry {
  return {
    asset: (a.signal.market_id.split('-')[0] ?? 'SOL') as AssetId,
    claim: a.claim,
    confirmedBreak: a.confirmedBreak,
    createdTs: a.nowSec,
    grade: a.grade ?? null,
    id: a.id,
    journey: a.journey,
    key: a.key ?? null,
    orderId: null,
    orderStatus: null,
    planVersion: a.planVersion,
    reasoning: a.reasoning.trim(),
    result: null,
    rows: a.rows,
    rules: a.rules,
    signalId: a.signal.id,
    sizeUsd: a.sizeUsd,
    state: 'sending',
    wallet: a.wallet,
    ...(a.signal.side ? { side: a.signal.side } : {}),
    ...(a.signal.leverage ? { leverage: a.signal.leverage } : {}),
  }
}
