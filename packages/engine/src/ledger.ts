import type { Direction } from './types.js';
import { BPS, checked, integer } from './validation.js';

const SCALE = 1_000_000_000n;
const RATE_SCALE = BigInt(BPS);

export interface PositionSize {
  readonly qtyNano: number;
  readonly collateralMicroUsd: number;
  readonly entryFeeMicroUsd: number;
}

export interface OpenPosition extends PositionSize {
  readonly entryPrice: number;
  readonly direction: Direction;
  readonly feeBpsPerSide: number;
  /** T-PD-27: 1 to 125; absent in positions stored before leverage existed, which are 1x. */
  readonly leverage?: number;
}

/** T-PD-27: the most leverage a paper order may use (founder, 2026-12-15: any whole number 1 to 125). */
export const MAX_LEVERAGE = 125;

export function assertLeverage(leverage: number): void {
  integer(leverage, 1, 'leverage');
  if (leverage > MAX_LEVERAGE) throw new RangeError(`leverage must be at most ${MAX_LEVERAGE}`);
}

/**
 * T-PD-27: the price at which a leveraged position has lost its margin: entry × (1 − 1/L) for a long, entry × (1 + 1/L) for a short,
 * rounded toward the entry (it liquidates no later than the exact price). At 1x there is none (null) on either side: a 1x order keeps
 * today's behaviour exactly (a 1x short gapping past twice its entry still exits as GAP, its loss capped at the margin as before).
 */
export function liquidationPrice(direction: Direction, entryPrice: number, leverage: number): number | null {
  integer(entryPrice, 1, 'entry price');
  assertLeverage(leverage);
  if (leverage === 1) return null;
  const entry = BigInt(entryPrice);
  const l = BigInt(leverage);
  if (direction === 'LONG') return checked(ceilPositive(entry * (l - 1n), l), 'liquidation price');
  return checked(entry * (l + 1n) / l, 'liquidation price');
}

/**
 * T-PD-27: what a position loses if it closes at its stop: notional × |entry − stop| / entry, plus the entry fee and the exit fee at
 * the stop, where notional = margin × leverage. Used for the plan's hard limits; not capped at the margin.
 */
export function lossAtStopMicroUsd(marginMicroUsd: number, leverage: number, entryPrice: number, stopPrice: number, feeBpsPerSide: number): number {
  integer(marginMicroUsd, 0, 'margin');
  integer(entryPrice, 1, 'entry price');
  integer(stopPrice, 1, 'stop price');
  assertLeverage(leverage);
  assertFee(feeBpsPerSide);
  const notional = BigInt(marginMicroUsd) * BigInt(leverage);
  const entry = BigInt(entryPrice);
  const stop = BigInt(stopPrice);
  const distance = ceilPositive(notional * (entry > stop ? entry - stop : stop - entry), entry);
  const atStop = notional * stop / entry;
  const fees = ceilPositive(notional * BigInt(feeBpsPerSide), RATE_SCALE) + ceilPositive(atStop * BigInt(feeBpsPerSide), RATE_SCALE);
  return checked(distance + fees, 'loss at stop');
}

export interface Settlement {
  readonly grossPnl: number;
  readonly exitFeeMicroUsd: number;
  readonly fees: number;
  readonly netPnl: number;
  readonly collateralAdjustmentMicroUsd: number;
  readonly releasedMicroUsd: number;
}

type ReservationTerms = {
  readonly orderId: string;
  readonly direction: Direction;
  readonly feeBpsPerSide: number;
  /** T-PD-27: absent in reservations stored before leverage existed (1x). */
  readonly leverage?: number;
};

type Reservation = ReservationTerms & (
  { readonly status: 'PENDING'; readonly budgetMicroUsd: number }
  | { readonly status: 'OPEN'; readonly position: OpenPosition }
);

export type LedgerEvent = ({ readonly type: 'RESERVE'; readonly budgetMicroUsd: number } & ReservationTerms)
  | { readonly type: 'OPEN'; readonly orderId: string; readonly entryPrice: number }
  | { readonly type: 'RELEASE'; readonly orderId: string }
  | { readonly type: 'CLOSE'; readonly orderId: string; readonly exitPrice: number };

export interface Ledger {
  readonly startingCashMicroUsd: number;
  readonly cashMicroUsd: number;
  readonly realizedPnlMicroUsd: number;
  readonly feesPaidMicroUsd: number;
  readonly reservation: Reservation | null;
}

function ceilPositive(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator;
}

function floorSigned(numerator: bigint, denominator: bigint): bigint {
  return numerator < 0n ? -ceilPositive(-numerator, denominator) : numerator / denominator;
}

function assertFee(feeBps: number): void {
  integer(feeBps, 0, 'fee bps');
  if (feeBps >= BPS) throw new RangeError('fee bps must be below 10000');
}

export function integerFill(reference: number, buy: boolean, frictionBps: number): number {
  integer(reference, 1, 'fill reference');
  integer(frictionBps, 0, 'friction bps');
  if (frictionBps >= BPS) throw new RangeError('friction bps must be below 10000');
  const numerator = BigInt(reference) * BigInt(buy ? BPS + frictionBps : BPS - frictionBps);
  return checked(buy ? ceilPositive(numerator, RATE_SCALE) : numerator / RATE_SCALE, 'fill price');
}

/**
 * The largest quantity whose collateral (notional / leverage, T-PD-27) plus the entry fee (on the whole notional) fits the budget
 * (the margin). At 1x the collateral is the notional, as before.
 */
export function sizePosition(budgetMicroUsd: number, entryPrice: number, feeBps: number, leverage = 1): PositionSize | null {
  integer(budgetMicroUsd, 1, 'budget');
  integer(entryPrice, 1, 'entry price');
  assertFee(feeBps);
  assertLeverage(leverage);
  const budget = BigInt(budgetMicroUsd);
  const price = BigInt(entryPrice);
  const fee = BigInt(feeBps);
  const lev = BigInt(leverage);
  const requirements = (qty: bigint) => {
    const notional = qty * price;
    return [ceilPositive(notional, SCALE * lev), notional * fee / (SCALE * RATE_SCALE)] as const;
  };
  let lower = 0n;
  let upper = budget * SCALE * lev / price;
  while (lower < upper) {
    const midpoint = (lower + upper + 1n) / 2n;
    const [collateral, entryFee] = requirements(midpoint);
    if (collateral + entryFee <= budget) lower = midpoint;
    else upper = midpoint - 1n;
  }
  if (lower === 0n) return null;
  const [collateral, entryFee] = requirements(lower);
  return { qtyNano: checked(lower, 'quantity'), collateralMicroUsd: checked(collateral, 'collateral'),
    entryFeeMicroUsd: checked(entryFee, 'entry fee') };
}

function grossAt(position: OpenPosition, mark: number): bigint {
  if (position.direction !== 'LONG' && position.direction !== 'SHORT') throw new RangeError('invalid direction');
  integer(position.qtyNano, 1, 'quantity');
  integer(position.entryPrice, 1, 'entry price');
  const delta = BigInt(mark) - BigInt(position.entryPrice);
  return floorSigned(BigInt(position.qtyNano) * (position.direction === 'LONG' ? delta : -delta), SCALE);
}

export function settlePosition(position: OpenPosition, exitPrice: number): Settlement {
  integer(exitPrice, 0, 'exit price');
  integer(position.collateralMicroUsd, 1, 'collateral');
  integer(position.entryFeeMicroUsd, 0, 'entry fee');
  assertFee(position.feeBpsPerSide);
  const gross = grossAt(position, exitPrice);
  const exitFee = BigInt(position.qtyNano) * BigInt(exitPrice) * BigInt(position.feeBpsPerSide) / (SCALE * RATE_SCALE);
  const fees = BigInt(position.entryFeeMicroUsd) + exitFee;
  const closeValue = BigInt(position.collateralMicroUsd) + gross - exitFee;
  const adjustment = closeValue < 0n ? -closeValue : 0n;
  return { grossPnl: checked(gross, 'gross P&L'), exitFeeMicroUsd: checked(exitFee, 'exit fee'),
    fees: checked(fees, 'total fees'), netPnl: checked(gross - fees + adjustment, 'net P&L'),
    collateralAdjustmentMicroUsd: checked(adjustment, 'collateral adjustment'),
    releasedMicroUsd: checked(closeValue + adjustment, 'released collateral') };
}

export function createLedger(startingCashMicroUsd: number): Ledger {
  integer(startingCashMicroUsd, 1, 'starting cash');
  return { startingCashMicroUsd, cashMicroUsd: startingCashMicroUsd, realizedPnlMicroUsd: 0,
    feesPaidMicroUsd: 0, reservation: null };
}

export function applyLedgerEvents(ledger: Ledger, events: readonly LedgerEvent[]): Ledger {
  return events.reduce((state, event): Ledger => {
    const reservation = state.reservation;
    if (event.type === 'RESERVE') {
      integer(event.budgetMicroUsd, 1, 'budget');
      assertFee(event.feeBpsPerSide);
      if (event.direction !== 'LONG' && event.direction !== 'SHORT') throw new RangeError('invalid direction');
      if (!event.orderId.trim()) throw new RangeError('order ID is required');
      if (reservation !== null) throw new RangeError('one pending or open order allowed');
      if (event.budgetMicroUsd > state.cashMicroUsd) throw new RangeError('insufficient cash');
      const leverage = event.leverage ?? 1;
      assertLeverage(leverage);
      return { ...state, cashMicroUsd: state.cashMicroUsd - event.budgetMicroUsd,
        reservation: { orderId: event.orderId, direction: event.direction, feeBpsPerSide: event.feeBpsPerSide,
          ...(leverage === 1 ? {} : { leverage }), status: 'PENDING', budgetMicroUsd: event.budgetMicroUsd } };
    }
    if (reservation === null || reservation.orderId !== event.orderId) throw new RangeError('event has no matching reservation');
    const cash = BigInt(state.cashMicroUsd);
    if (event.type === 'CLOSE') {
      if (reservation.status !== 'OPEN') throw new RangeError('only an open position can settle');
      const settlement = settlePosition(reservation.position, event.exitPrice);
      return { ...state, reservation: null,
        cashMicroUsd: checked(cash + BigInt(settlement.releasedMicroUsd), 'cash'),
        realizedPnlMicroUsd: checked(BigInt(state.realizedPnlMicroUsd) + BigInt(settlement.netPnl), 'realized P&L'),
        feesPaidMicroUsd: checked(BigInt(state.feesPaidMicroUsd) + BigInt(settlement.exitFeeMicroUsd), 'fees paid') };
    }
    if (reservation.status !== 'PENDING') throw new RangeError('event requires a pending reservation');
    const { budgetMicroUsd, direction, feeBpsPerSide, orderId } = reservation;
    const leverage = reservation.leverage ?? 1;
    const budget = BigInt(budgetMicroUsd);
    if (event.type === 'RELEASE') {
      return { ...state, cashMicroUsd: checked(cash + budget, 'cash'), reservation: null };
    }
    const size = sizePosition(budgetMicroUsd, event.entryPrice, feeBpsPerSide, leverage);
    if (size === null) throw new RangeError('budget cannot fill one nano-SOL');
    const lev = leverage === 1 ? {} : { leverage };
    return { ...state,
      cashMicroUsd: checked(cash + budget - BigInt(size.collateralMicroUsd) - BigInt(size.entryFeeMicroUsd), 'cash'),
      feesPaidMicroUsd: checked(BigInt(state.feesPaidMicroUsd) + BigInt(size.entryFeeMicroUsd), 'fees paid'),
      reservation: { orderId, direction, feeBpsPerSide, ...lev, status: 'OPEN',
        position: { ...size, entryPrice: event.entryPrice, direction, feeBpsPerSide, ...lev } } };
  }, ledger);
}

export function equityMicroUsd(ledger: Ledger, mark?: number): number {
  if (mark !== undefined) integer(mark, 1, 'mark');
  const cash = BigInt(ledger.cashMicroUsd);
  const reservation = ledger.reservation;
  if (reservation === null) return ledger.cashMicroUsd;
  if (reservation.status === 'PENDING') return checked(cash + BigInt(reservation.budgetMicroUsd), 'equity');
  const position = reservation.position;
  if (mark === undefined) throw new RangeError('open position requires a mark');
  const markedCollateral = BigInt(position.collateralMicroUsd) + grossAt(position, mark);
  return checked(cash + (markedCollateral < 0n ? 0n : markedCollateral), 'equity');
}
