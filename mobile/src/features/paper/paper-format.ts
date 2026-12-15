// Paper-trading display helpers. Money arrives as integer micro-USD and quantities as integer nano-units (contract
// conventions); everything here formats them with integer arithmetic, never with float division, so what is shown is
// exactly what the ledger holds (rounded half away from zero only at the last displayed digit).

import type { CancelReason, ExitReason, Order, OrderStatus } from '@/features/data/api'

function group(intPart: string) {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** Micro-USD → "$1,234.56" (or "−$12.30"), exact in integers. */
export function microUsd(micro: number, decimals: 0 | 2 = 2): string {
  const neg = micro < 0
  const abs = Math.abs(Math.trunc(micro))
  const unit = decimals === 2 ? 10_000 : 1_000_000 // micro per displayed step
  let steps = Math.floor(abs / unit)
  if (abs % unit >= unit / 2) steps += 1
  const whole = decimals === 2 ? Math.floor(steps / 100) : steps
  const frac = decimals === 2 ? String(steps % 100).padStart(2, '0') : ''
  const text = `$${group(String(whole))}${decimals === 2 ? `.${frac}` : ''}`
  return neg && steps !== 0 ? `−${text}` : text
}

/** Signed P&L: "+$12.30", "−$4.00", "$0.00". */
export function signedMicroUsd(micro: number): string {
  const t = microUsd(micro)
  if (micro > 0 && t !== '$0.00') return `+${t}`
  return t
}

/** Nano-units of the base asset → "1.5 SOL", up to 6 decimals, trailing zeros trimmed. */
export function qtyNano(nano: number, base: string): string {
  const abs = Math.abs(Math.trunc(nano))
  let whole = Math.floor(abs / 1_000_000_000)
  let micro = Math.floor((abs % 1_000_000_000) / 1_000) // 6 decimals
  if (abs % 1_000 >= 500) micro += 1
  if (micro >= 1_000_000) {
    whole += 1
    micro -= 1_000_000
  }
  const frac = String(micro).padStart(6, '0').replace(/0+$/, '')
  return `${group(String(whole))}${frac ? `.${frac}` : ''} ${base}`
}

/** A price in micro-USD per unit, shown with cents (or more for cheap assets). */
export function priceMicro(micro: number): string {
  return microUsd(micro)
}

export const ORDER_STATUS_TEXT: Record<OrderStatus, string> = {
  CANCELLED: 'Cancelled',
  CLOSED: 'Closed',
  OPEN: 'Open',
  PENDING: 'Pending · fills at the next hourly open',
}

export const EXIT_TEXT: Record<ExitReason, string> = {
  GAP: 'Closed after a gap in the data',
  LIQUIDATED: 'Liquidated',
  MANUAL: 'Closed by you',
  SL: 'Stop hit first',
  TIMEOUT: 'Time limit reached',
  TP: 'Target hit first',
}

export const CANCEL_TEXT: Record<CancelReason, string> = {
  BARRIERS_AT_FILL: 'Cancelled: the stop or target was already crossed at the fill price',
  ENTRY_BAR_INVALID: 'Cancelled: the entry hour had no usable data',
  ENTRY_BAR_MISSING: 'Cancelled: the entry hour had no data',
  PLAN_LOSS_EXCEEDED: 'Cancelled before it opened: at the real fill, the loss at the stop was over your plan limit',
  SIZE_TOO_SMALL: 'Cancelled: the order was too small to fill',
  USER_CANCELLED: 'Cancelled by you',
}

/** One plain line about where an order stands. */
export function orderStatusLine(
  o: Pick<Order, 'status' | 'exit_reason' | 'cancel_reason' | 'close_requested'>,
): string {
  if (o.status === 'CANCELLED') return o.cancel_reason ? CANCEL_TEXT[o.cancel_reason] : 'Cancelled'
  if (o.status === 'CLOSED') return o.exit_reason ? EXIT_TEXT[o.exit_reason] : 'Closed'
  if (o.status === 'OPEN' && o.close_requested) return 'Open · closes at the next hourly open'
  return ORDER_STATUS_TEXT[o.status]
}

/** Order amounts the order sheet offers, in whole virtual USD. Presets only, so no free-text parsing is needed. */
export const ORDER_SIZES_USD = [100, 500, 1000, 2500] as const

export function usdToMicro(usd: number): number {
  return Math.round(usd) * 1_000_000
}

/** A fresh idempotency key (contract: 8–64 chars). One per tap; reused only to replay the same failed request. */
export function newIdempotencyKey(random: () => number = Math.random): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let s = 'ord_'
  for (let i = 0; i < 24; i++) s += alphabet[Math.floor(random() * alphabet.length)]
  return s
}

/** Which order to show first: the live one (open or pending), then the most recent. */
export function sortOrders(orders: Order[]): Order[] {
  const rank = (o: Order) => (o.status === 'OPEN' ? 0 : o.status === 'PENDING' ? 1 : 2)
  return [...orders].sort((a, b) => rank(a) - rank(b) || b.created_ts - a.created_ts)
}

export function hasActiveOrder(orders: Order[]): boolean {
  return orders.some((o) => o.status === 'OPEN' || o.status === 'PENDING')
}

/** T-PD-18: when a pending order's fill shows (the paper order card and the Diary entry). */
export const PENDING_FILL_LINE = 'You will see the fill after that hour closes.'
/** The card's body after a pending order is placed. */
export const PENDING_PLACED_BODY = `It is pending until the next hourly open. ${PENDING_FILL_LINE} You can cancel it in Play before then.`
