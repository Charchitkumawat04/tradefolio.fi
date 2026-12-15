import type { Bar, Direction, ExecutionOptions, ExitReason, NoFillReason, SameBarRule, TradeTerms } from './types.js';
import { assertBar, assertTerms, checked, HOUR, integer, isUsableBar } from './validation.js';

export interface Clock {
  readonly decisionTs: number;
  readonly scheduledEntryTs: number;
  readonly intervalSeconds: number;
  readonly sameBarRule: SameBarRule;
}

export interface Entry {
  readonly entryTs: number;
  readonly entryPrice: number;
  readonly slPrice: number;
  readonly tpPrice: number;
  /** T-PD-27: leveraged paper positions only; absent or null means none (research trades, 1x long). */
  readonly liquidationPrice?: number | null;
}

export type ExecutionState<Fill extends Entry> = { readonly status: 'PENDING' } | {
  readonly status: 'OPEN'; readonly entry: Fill; readonly gapPending: boolean;
} | { readonly status: 'CANCELLED'; readonly reason: NoFillReason } | {
  readonly status: 'CLOSED'; readonly entry: Fill; readonly exit: Exit;
};

export interface Exit {
  readonly ts: number;
  readonly reference: number;
  readonly reason: ExitReason;
}

export function createClock(decisionBar: Bar, terms: TradeTerms, options: ExecutionOptions): Clock {
  const { intervalSeconds = HOUR, entryDelayBars = 1, sameBarRule = 'STOP_FIRST' } = options;
  integer(intervalSeconds, 1, 'intervalSeconds');
  integer(entryDelayBars, 0, 'entryDelayBars');
  assertTerms(terms);
  assertBar(decisionBar, intervalSeconds);
  if (!isUsableBar(decisionBar)) throw new RangeError('decision bar must be valid and nonflat');
  if (sameBarRule !== 'STOP_FIRST' && sameBarRule !== 'TARGET_FIRST') throw new RangeError('invalid sameBarRule');
  const scheduledEntryTs = checked(BigInt(decisionBar.closeTs) + BigInt(entryDelayBars) * BigInt(intervalSeconds), 'scheduled entry');
  checked(BigInt(scheduledEntryTs) + BigInt(terms.horizonBars) * BigInt(intervalSeconds), 'scheduled horizon');
  return { decisionTs: decisionBar.closeTs, scheduledEntryTs, intervalSeconds, sameBarRule };
}

export function checkNextBar(bar: Bar, previous: Bar, intervalSeconds: number): boolean {
  assertBar(bar, intervalSeconds);
  if (bar.openTs === previous.openTs) {
    if (bar.closeTs === previous.closeTs && bar.o === previous.o && bar.h === previous.h
      && bar.l === previous.l && bar.c === previous.c && bar.v === previous.v && bar.valid === previous.valid) return false;
    throw new RangeError('conflicting duplicate bar');
  }
  if (bar.openTs < previous.closeTs) throw new RangeError('bars must be strictly increasing');
  return true;
}

/**
 * T-PD-27: an exit whose reference reached the liquidation price closes at the liquidation price instead (loss capped at the margin
 * by settlement). The checks keep their order; because a stop is always nearer than liquidation, a bar that reaches both inside the
 * bar closes at the stop, and only an open or a gap beyond liquidation liquidates.
 */
function matchExit(bar: Bar, entry: Entry, direction: Direction, clock: Clock, horizon: number,
  gap: boolean, manualCloseTs: number | undefined): Exit | undefined {
  const exit = matchBarrierExit(bar, entry, direction, clock, horizon, gap, manualCloseTs);
  const liq = entry.liquidationPrice;
  if (exit === undefined || liq === undefined || liq === null) return exit;
  const reached = direction === 'LONG' ? exit.reference <= liq : exit.reference >= liq;
  return reached ? { ts: exit.ts, reference: liq, reason: 'LIQUIDATED' } : exit;
}

function matchBarrierExit(bar: Bar, entry: Entry, direction: Direction, clock: Clock, horizon: number,
  gap: boolean, manualCloseTs: number | undefined): Exit | undefined {
  const long = direction === 'LONG';
  if (gap) {
    const reference = long ? Math.min(bar.o, entry.slPrice) : Math.max(bar.o, entry.slPrice);
    return { ts: bar.openTs, reference, reason: 'GAP' };
  }
  if (long ? bar.o <= entry.slPrice : bar.o >= entry.slPrice) {
    return { ts: bar.openTs, reference: bar.o, reason: 'SL' };
  }
  if (long ? bar.o >= entry.tpPrice : bar.o <= entry.tpPrice) {
    return { ts: bar.openTs, reference: entry.tpPrice, reason: 'TP' };
  }
  if (manualCloseTs !== undefined && bar.openTs >= manualCloseTs) {
    return { ts: bar.openTs, reference: bar.o, reason: 'MANUAL' };
  }
  const stopHit = long ? bar.l <= entry.slPrice : bar.h >= entry.slPrice;
  const targetHit = long ? bar.h >= entry.tpPrice : bar.l <= entry.tpPrice;
  if (stopHit && (!targetHit || clock.sameBarRule === 'STOP_FIRST')) {
    return { ts: bar.closeTs, reference: entry.slPrice, reason: 'SL' };
  }
  if (targetHit) return { ts: bar.closeTs, reference: entry.tpPrice, reason: 'TP' };
  if ((bar.closeTs - entry.entryTs) / clock.intervalSeconds >= horizon) {
    return { ts: bar.closeTs, reference: bar.c, reason: 'TIMEOUT' };
  }
  return undefined;
}

export function advance<Fill extends Entry>(state: ExecutionState<Fill>, bar: Bar, previous: Bar,
  clock: Clock, terms: TradeTerms, enter: (bar: Bar) => Fill | NoFillReason,
  manualCloseTs?: number): { state: ExecutionState<Fill>; opened?: Fill } {
  if (state.status === 'CLOSED' || state.status === 'CANCELLED') return { state };
  const usable = isUsableBar(bar);
  if (state.status === 'OPEN') {
    if (!usable) return { state: { ...state, gapPending: true } };
    const exit = matchExit(bar, state.entry, terms.direction, clock, terms.horizonBars,
      state.gapPending || bar.openTs !== previous.closeTs, manualCloseTs);
    return { state: exit === undefined ? state : { status: 'CLOSED', entry: state.entry, exit } };
  }
  if (bar.openTs < clock.scheduledEntryTs) return { state };
  if (bar.openTs > clock.scheduledEntryTs) return { state: { status: 'CANCELLED', reason: 'MISSING_ENTRY_BAR' } };
  if (!usable) return { state: { status: 'CANCELLED', reason: 'INVALID_ENTRY_BAR' } };
  const opened = enter(bar);
  if (typeof opened === 'string') return { state: { status: 'CANCELLED', reason: opened } };
  const exit = matchExit(bar, opened, terms.direction, clock, terms.horizonBars, false, undefined);
  return { state: exit === undefined ? { status: 'OPEN', entry: opened, gapPending: false }
    : { status: 'CLOSED', entry: opened, exit }, opened };
}
