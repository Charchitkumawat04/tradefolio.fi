// T-PD-26: in-app notifications, built only from state the app already fetched (the paper portfolio, the plan on this
// phone, plan access, a held restart receipt). No push, no permission, no background work: events appear when the app
// fetches. Pure (no React, no storage), so derivation and de-duplication are tested.

import { priceMicro , signedMicroUsd } from '@/features/paper/paper-format'
import { sideLine } from '@/features/paper/trade-summary'
import type { Order } from '@/features/data/api'
import { utcDay } from '@/features/data/format'

export type NoticeKind =
  | 'filled'
  | 'stop'
  | 'target'
  | 'time-limit'
  | 'liquidated'
  | 'cancelled'
  | 'trade-limit'
  | 'loss-limit'
  | 'access-expiring'
  | 'access-expired'
  | 'restart-held'

export interface AppNotice {
  /** One per event: the same event seen again keeps its first entry. */
  id: string
  kind: NoticeKind
  title: string
  line: string
  /** Unix seconds of the event (when known; otherwise when the app first saw it). */
  ts: number
  /** The screen a tap opens. */
  route: string
  read: boolean
}

export type NoticeEvent = Omit<AppNotice, 'read'>

/** The list keeps at most this many, newest first. */
export const MAX_NOTICES = 100

const DAY = 86_400
const base = (o: Order) => o.market_id.split('-')[0] ?? o.market_id
const tradeRoute = (o: Order) => `/play/trade/${encodeURIComponent(o.id)}`
// T-PD-30 (QAS findings 3 and 4): the side with its leverage, 1–125× ("Short 125× SOL"), as on the trade cards.
const what = (o: Order) => `${sideLine(o)} ${base(o)}`

/** The paper order events of one order: its fill, then how it closed or that it was cancelled. */
export function orderEvents(o: Order): NoticeEvent[] {
  const out: NoticeEvent[] = []
  const route = tradeRoute(o)
  if (typeof o.entry_ts === 'number' && (o.status === 'OPEN' || o.status === 'CLOSED')) {
    out.push({ id: `filled:${o.id}`, kind: 'filled', line: `${what(o)} paper order filled at the hourly open.`, route, title: 'Paper order filled', ts: o.entry_ts })
  }
  if (o.status === 'CANCELLED') {
    out.push({ id: `cancelled:${o.id}`, kind: 'cancelled', line: `${what(o)} paper order was cancelled.`, route, title: 'Paper order cancelled', ts: o.exit_ts ?? o.created_ts })
  }
  if (o.status === 'CLOSED') {
    const ts = o.exit_ts ?? o.entry_ts ?? o.created_ts
    const result = typeof o.pnl_micro_usd === 'number' ? ` Paper result ${signedMicroUsd(o.pnl_micro_usd)}.` : ''
    const r = String(o.exit_reason ?? '')
    const close = (kind: NoticeKind, title: string, line: string): NoticeEvent => ({
      id: `${kind}:${o.id}`,
      kind,
      line: `${what(o)}: ${line}${result}`,
      route,
      title,
      ts,
    })
    // The contract settles LIQUIDATED at exactly the rounded liquidation price, so the price said is the exit price.
    if (/^liquidat/i.test(r))
      out.push(
        close(
          'liquidated',
          'Paper position liquidated',
          typeof o.exit_price === 'number'
            ? `closed at its liquidation price, ${priceMicro(o.exit_price)}.`
            : 'closed at its liquidation price.',
        ),
      )
    else if (r === 'SL') out.push(close('stop', 'Stop hit', 'closed at its stop.'))
    else if (r === 'TP') out.push(close('target', 'Target hit', 'closed at its target.'))
    else if (r === 'TIMEOUT') out.push(close('time-limit', 'Time limit reached', 'closed at its time limit.'))
  }
  return out
}

export interface DeriveInput {
  nowSec: number
  /** The journey's paper orders, as last fetched; null when not fetched. */
  orders: readonly Order[] | null
  /** The plan in force on this phone, or null. */
  plan: { maxTradesPerDay: number | null; maxLossPerTradeUsd: number | null } | null
  /** Paper trades counted today against the plan, with the day's start (Unix seconds); null when not known. */
  today: { count: number; dayStart: number } | null
  /** Plan access as last fetched, or null. */
  access: { active: boolean; until: number | null } | null
  /** A restart receipt held on this phone (a possibly paid refusal), or null. */
  heldRestart: { signature: string; ts: number } | null
}

/** Every event the fetched state shows now. Ids are stable, so the same state gives the same ids every time. */
export function deriveEvents(i: DeriveInput): NoticeEvent[] {
  const out: NoticeEvent[] = []
  for (const o of i.orders ?? []) out.push(...orderEvents(o))

  const limit = i.plan?.maxTradesPerDay ?? null
  if (limit !== null && limit > 0 && i.today && i.today.count >= limit) {
    out.push({
      id: `trade-limit:${i.today.dayStart}`,
      kind: 'trade-limit',
      line: `You have placed ${i.today.count} paper trades today; your plan allows ${limit}.`,
      route: '/diary/plan',
      title: 'Daily trade limit reached',
      ts: i.nowSec,
    })
  }

  const maxLoss = i.plan?.maxLossPerTradeUsd ?? null
  if (maxLoss !== null && maxLoss > 0) {
    for (const o of i.orders ?? []) {
      if (o.status !== 'CLOSED' || typeof o.pnl_micro_usd !== 'number') continue
      if (-o.pnl_micro_usd < maxLoss * 1_000_000) continue
      out.push({
        id: `loss-limit:${o.id}`,
        kind: 'loss-limit',
        line: `${what(o)} lost ${signedMicroUsd(o.pnl_micro_usd)} paper, at or past your plan's loss limit per trade.`,
        route: tradeRoute(o),
        title: 'Loss limit reached',
        ts: o.exit_ts ?? i.nowSec,
      })
    }
  }

  const a = i.access
  if (a && a.until !== null) {
    if (a.active && a.until > i.nowSec && a.until - i.nowSec <= 3 * DAY) {
      out.push({
        id: `access-expiring:${a.until}`,
        kind: 'access-expiring',
        line: 'Your plan access ends in 3 days or less.',
        route: '/profile/plan-access',
        title: 'Plan access ends soon',
        ts: i.nowSec,
      })
    } else if (a.until <= i.nowSec) {
      out.push({
        id: `access-expired:${a.until}`,
        kind: 'access-expired',
        line: 'Your plan access has ended.',
        route: '/profile/plan-access',
        title: 'Plan access ended',
        ts: a.until,
      })
    }
  }

  if (i.heldRestart) {
    out.push({
      id: `restart-held:${i.heldRestart.signature}`,
      kind: 'restart-held',
      line: 'tradefolio.fi has not recorded your restart. Do not pay again. Keep the receipt.',
      route: '/play/journey-commit',
      title: 'Restart receipt held',
      ts: i.heldRestart.ts,
    })
  }
  return out
}

/**
 * Adds new events to the list. One entry per event id: a known id keeps its first entry and read state. Newest first,
 * at most MAX_NOTICES. With `seedRead` (the first sync for a wallet), the history already there arrives read, so a
 * first launch does not show every past trade as new.
 */
export function mergeNotices(list: readonly AppNotice[], events: readonly NoticeEvent[], seedRead = false): AppNotice[] {
  const byId = new Map<string, AppNotice>()
  for (const n of list) if (!byId.has(n.id)) byId.set(n.id, n)
  for (const e of events) if (!byId.has(e.id)) byId.set(e.id, { ...e, read: seedRead })
  return [...byId.values()].sort((a, b) => b.ts - a.ts || (a.id < b.id ? -1 : 1)).slice(0, MAX_NOTICES)
}

export function unreadCount(list: readonly AppNotice[]): number {
  return list.reduce((n, x) => n + (x.read ? 0 : 1), 0)
}

export function markAllRead(list: readonly AppNotice[]): AppNotice[] {
  return list.map((n) => (n.read ? n : { ...n, read: true }))
}

export function markRead(list: readonly AppNotice[], id: string): AppNotice[] {
  return list.map((n) => (n.id === id && !n.read ? { ...n, read: true } : n))
}

/** "15 Dec 14:05 UTC". */
export function noticeTime(ts: number): string {
  const d = new Date(ts * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${utcDay(ts)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`
}

/** "Notifications, 3 unread". */
export function bellLabel(unread: number): string {
  return `Notifications, ${unread} unread`
}

const KINDS = new Set<NoticeKind>([
  'filled',
  'stop',
  'target',
  'time-limit',
  'liquidated',
  'cancelled',
  'trade-limit',
  'loss-limit',
  'access-expiring',
  'access-expired',
  'restart-held',
])

/** The stored list; anything unreadable is dropped entry by entry, never guessed. */
export function parseNotices(raw: string | undefined): AppNotice[] | null {
  if (raw === undefined) return null
  try {
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return []
    return v.filter(
      (n): n is AppNotice =>
        typeof n === 'object' &&
        n !== null &&
        typeof n.id === 'string' &&
        KINDS.has(n.kind) &&
        typeof n.title === 'string' &&
        typeof n.line === 'string' &&
        Number.isSafeInteger(n.ts) &&
        typeof n.route === 'string' &&
        n.route.startsWith('/') &&
        typeof n.read === 'boolean',
    ).slice(0, MAX_NOTICES)
  } catch {
    return []
  }
}
