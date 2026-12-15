import { describe, expect, it } from 'vitest';
import { applyLedgerEvents, createLedger, equityMicroUsd, integerFill, placeOrder, requestManualClose,
  settlePosition, sizePosition, step } from '../src/index.js';
import type { Direction, Ledger, OrderRequest } from '../src/index.js';
import { bar, HOUR, ZERO } from './bars.js';

const USD = 1_000_000;
const decision = bar(0, 100 * USD, 101 * USD, 99 * USD, 100 * USD);
const fee = { ...ZERO, feeBpsPerSide: 100 };

type AbsoluteRequest = Extract<OrderRequest, { readonly slPrice: number }>;

function request(direction: Direction = 'LONG', overrides: Partial<AbsoluteRequest> = {}): AbsoluteRequest {
  return { id: 'paper-1', direction, leverage: 1, notionalMicroUsd: 101 * USD,
    slPrice: (direction === 'LONG' ? 90 : 110) * USD, tpPrice: (direction === 'LONG' ? 120 : 80) * USD,
    horizonBars: 3, ...overrides };
}

function open(ledger = createLedger(200 * USD)) {
  const placed = placeOrder(ledger, request(), decision, fee);
  const reserved = applyLedgerEvents(ledger, placed.events);
  const fill = step(placed.order, bar(2, 100 * USD, 108 * USD, 98 * USD, 103 * USD), fee);
  return { placed, reserved, fill, ledger: applyLedgerEvents(reserved, fill.events) };
}

describe('integer paper ledger and order reducer', () => {
  it('reserves the all-in budget, charges the entry fee, and marks open equity', () => {
    const state = open();
    // 200 − 101 = 99 free; 1 SOL at 100 locks 100 and pays 1 in fees. At 103 equity = 99 + 100 + 3.
    expect(state.placed.order.status).toBe('PENDING');
    expect(state.reserved.cashMicroUsd).toBe(99 * USD);
    expect(equityMicroUsd(state.reserved)).toBe(200 * USD);
    expect(state.fill.order).toMatchObject({ status: 'OPEN', entry: { qtyNano: 1_000_000_000, entryFeeMicroUsd: USD } });
    expect(state.ledger).toMatchObject({ cashMicroUsd: 99 * USD, feesPaidMicroUsd: USD, realizedPnlMicroUsd: 0 });
    expect(equityMicroUsd(state.ledger, 103 * USD)).toBe(202 * USD);
    expect(() => equityMicroUsd(state.ledger)).toThrow(/mark/);
  });

  it('uses BigInt intermediates and floors size rather than overspending', () => {
    // A 1-micro budget buys 333,333,333 nano at 3 micro/SOL; one more nano rounds collateral up to 2.
    expect(sizePosition(1, 3, 0)).toEqual({ qtyNano: 333_333_333, collateralMicroUsd: 1, entryFeeMicroUsd: 0 });
    expect(sizePosition(1, 1_000_000_001, 0)).toBeNull();
    expect(() => sizePosition(Number.MAX_SAFE_INTEGER, 1, 0)).toThrow(/safe integer range/);
  });

  it('rounds integer fills adversely and sub-micro fees down', () => {
    // At one bp, 101 × 1.0001 = 101.0101 and 101 × .9999 = 100.9899.
    expect(integerFill(101, true, 1)).toBe(102);
    expect(integerFill(101, false, 1)).toBe(100);
    // Just below 1 SOL the 25% fee floors to 0; exactly 1 SOL adds a 1-micro fee and exceeds budget.
    expect(sizePosition(4, 4, 2500)).toEqual({ qtyNano: 999_999_999, collateralMicroUsd: 4, entryFeeMicroUsd: 0 });
  });

  it('rounds fractional losses away from zero', () => {
    // Half a SOL at 5 costs a rounded 3; an exit at 4 loses 0.5 micro, rounded to a loss of 1.
    expect(settlePosition({ direction: 'LONG', qtyNano: 500_000_000, collateralMicroUsd: 3,
      entryPrice: 5, entryFeeMicroUsd: 0, feeBpsPerSide: 0 }, 4))
      .toMatchObject({ grossPnl: -1, netPnl: -1, releasedMicroUsd: 2 });
  });

  it.each([0, -1, NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1])('rejects invalid cash and notional %s', (amount) => {
    expect(() => createLedger(amount)).toThrow(/safe integer/);
    expect(() => placeOrder(createLedger(200 * USD), request('LONG', { notionalMicroUsd: amount }), decision, fee))
      .toThrow(/safe integer/);
  });

  it('rejects unaffordable orders, unsupported leverage and inverted absolute barriers', () => {
    const ledger = createLedger(100 * USD);
    expect(() => placeOrder(ledger, request(), decision, fee)).toThrow(/insufficient cash/);
    // T-PD-27: leverage 1 to 10 is supported; anything else is refused
    for (const leverage of [0, 126, 1.5]) expect(() => placeOrder(ledger, request('LONG', { leverage }), decision, fee)).toThrow(/leverage/);
    expect(() => placeOrder(ledger, request('LONG', { notionalMicroUsd: 1, slPrice: 105 * USD }), decision, fee)).toThrow(/bracket/);
  });

  it('rejects a second active reservation', () => {
    const state = open();
    expect(() => placeOrder(state.reserved, request('LONG', { id: 'paper-2' }), decision, fee)).toThrow(/one pending/);
    expect(() => applyLedgerEvents(state.reserved, state.placed.events)).toThrow(/one pending/);
  });

  it('treats identical latest bars as no-ops and rejects revisions or older bars', () => {
    const state = open();
    const later = bar(3, 103 * USD, 108 * USD, 98 * USD, 103 * USD);
    const progressed = step(state.fill.order, later, fee);
    expect(progressed.order.lastBar).toEqual(later);
    expect(step(progressed.order, { ...later }, fee)).toEqual({ order: progressed.order, events: [] });
    expect(step(progressed.order, later, fee).order).toBe(progressed.order);
    expect(() => step(progressed.order, { ...later, c: 102 * USD }, fee)).toThrow(/conflicting duplicate/);
    expect(() => step(progressed.order, state.fill.order.lastBar, fee)).toThrow(/strictly increasing/);
  });

  it('does not infer a gap across a valid bar with no state transition', () => {
    const state = open();
    const stillOpen = step(state.fill.order, bar(3, 103 * USD, 108 * USD, 98 * USD, 103 * USD), fee);
    const closed = step(stillOpen.order, bar(4, 103 * USD, 121 * USD, 98 * USD, 103 * USD), fee);
    expect(closed.order).toMatchObject({ status: 'CLOSED', exit: { reason: 'TP' } });
  });

  it('returns cash on cancellation and prevents a late bar from resurrecting an order', () => {
    const state = open();
    const cancelled = step(state.placed.order, bar(2, 100 * USD, 100 * USD, 100 * USD, 100 * USD), fee);
    expect(cancelled.order).toMatchObject({ status: 'CANCELLED', reason: 'INVALID_ENTRY_BAR' });
    expect(applyLedgerEvents(state.reserved, cancelled.events)).toEqual(createLedger(200 * USD));
    expect(step(cancelled.order, bar(3, 105 * USD, 110 * USD, 95 * USD, 100 * USD), fee).events).toEqual([]);
  });

  it('cancels when one nano-SOL cannot be afforded', () => {
    const placed = placeOrder(createLedger(1), { ...request('LONG', { notionalMicroUsd: 1 }), tpPrice: 2_000_000_000 }, decision, ZERO);
    const result = step(placed.order, bar(2, 1_500_000_000, 1_600_000_000, 1_400_000_000, 1_500_000_000), ZERO);
    expect(result.order).toMatchObject({ status: 'CANCELLED', reason: 'SIZE_TOO_SMALL' });
  });

  it('keeps paper percentage barriers anchored to the rounded fill', () => {
    const costs = { ...ZERO, halfSpreadBps: 100 };
    const placed = placeOrder(createLedger(200 * USD), { id: 'percent', direction: 'LONG', horizonBars: 2,
      notionalMicroUsd: 101 * USD, leverage: 1, slBps: 1000, tpBps: 2000 }, decision, costs);
    const opened = step(placed.order, bar(2, 100 * USD, 120 * USD, 99 * USD, 110 * USD), costs);
    // Fill is 101; stop 90.9 and target 121.2; the high of 120 is not a target fill.
    expect(opened.order).toMatchObject({ status: 'OPEN', entry: { entryPrice: 101 * USD,
      slPrice: 90_900_000, tpPrice: 121_200_000 } });
  });

  it('enforces a single manual request, with no replayed events', () => {
    const state = open();
    expect(() => requestManualClose(state.fill.order, 3 * HOUR - 1)).toThrow(/timestamp/);
    const requested = requestManualClose(state.fill.order, 3 * HOUR);
    expect(requestManualClose(requested, 3 * HOUR + 1)).toBe(requested);
    const nextBar = bar(3, 105 * USD, 121 * USD, 85 * USD, 110 * USD);
    const closed = step(requested, nextBar, fee);
    // 105 − 100 − 1 − 1.05 = 2.95 net, ending cash 202.95.
    expect(closed.order).toMatchObject({ status: 'CLOSED', exitPrice: 105 * USD,
      exit: { reason: 'MANUAL' }, settlement: { netPnl: 2_950_000 } });
    expect(applyLedgerEvents(state.ledger, closed.events).cashMicroUsd).toBe(202_950_000);
    expect(step(closed.order, nextBar, fee).events).toEqual([]);
  });

  it('rejects changing the execution costs mid-order', () => {
    const state = open();
    expect(() => step(state.fill.order, bar(3, 105 * USD, 121 * USD, 85 * USD, 110 * USD), ZERO)).toThrow(/cannot change/);
  });

  it('bounds a gapped hypothetical short to isolated cash and discloses the adjustment', () => {
    let ledger = createLedger(101 * USD);
    const placed = placeOrder(ledger, request('SHORT'), decision, fee);
    ledger = applyLedgerEvents(ledger, placed.events);
    const opened = step(placed.order, bar(2, 100 * USD, 101 * USD, 95 * USD, 96 * USD), fee);
    ledger = applyLedgerEvents(ledger, opened.events);
    const closed = step(opened.order, bar(5, 250 * USD, 280 * USD, 245 * USD, 260 * USD), fee);
    // T-PD-30: a 1x short liquidates at twice its entry (200), not at the 250 open. Gross −100, fees 1+2. Close collateral
    // 100−100−2 = −2; floor to zero with a 2 adjustment. The loss is still the whole 101 budget, never more.
    expect(closed.order).toMatchObject({ status: 'CLOSED', exitPrice: 200 * USD, exit: { reason: 'LIQUIDATED', reference: 200 * USD },
      settlement: { grossPnl: -100 * USD, fees: 3 * USD, collateralAdjustmentMicroUsd: 2 * USD, netPnl: -101 * USD } });
    expect(applyLedgerEvents(ledger, closed.events)).toMatchObject({ cashMicroUsd: 0, realizedPnlMicroUsd: -101 * USD });
  });

  it('reconciles 20 sequential trades exactly, including entry-bar opens and closes', () => {
    let ledger: Ledger = createLedger(200 * USD);
    let total = 0;
    for (let index = 0; index < 20; index++) {
      const isLong = index % 2 === 0;
      const hour = index * 4;
      const placed = placeOrder(ledger, request(isLong ? 'LONG' : 'SHORT', { id: `order-${index}` }),
        bar(hour, 100 * USD, 101 * USD, 99 * USD, 100 * USD), fee);
      ledger = applyLedgerEvents(ledger, placed.events);
      const closed = step(placed.order, bar(hour + 2, 100 * USD, (isLong ? 120 : 110) * USD, 99 * USD, 105 * USD), fee);
      expect(closed.events.map(({ type }) => type)).toEqual(['OPEN', 'CLOSE']);
      if (closed.order.status !== 'CLOSED') throw new Error('expected close');
      // A long earns 20−1−1.2 = 17.8; a short loses 10+1+1.1 = 12.1. Ten pairs earn 57.
      expect(closed.order.settlement.netPnl).toBe((isLong ? 17_800_000 : -12_100_000));
      total += closed.order.settlement.netPnl;
      ledger = applyLedgerEvents(ledger, closed.events);
      expect(ledger.cashMicroUsd).toBe(ledger.startingCashMicroUsd + total);
    }
    expect(ledger).toMatchObject({ cashMicroUsd: 257 * USD, realizedPnlMicroUsd: 57 * USD, feesPaidMicroUsd: 43 * USD });
  });
});
