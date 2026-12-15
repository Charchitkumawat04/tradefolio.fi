// T-PD-27 part A: paper long and short with leverage 1 to 125 (virtual money only).
import { describe, expect, it } from 'vitest';
import { applyLedgerEvents, createLedger, estimateLossAtStop, liquidationPrice, lossAtStop, placeOrder, positionNotionalMicroUsd, sizePosition, step } from '../src/index.js';
import type { Direction, Ledger, OrderRequest } from '../src/index.js';
import { bar, ZERO } from './bars.js';

const USD = 1_000_000;
const decision = bar(0, 100 * USD, 101 * USD, 99 * USD, 100 * USD);
type AbsoluteRequest = Extract<OrderRequest, { readonly slPrice: number }>;

function request(direction: Direction, leverage: number, overrides: Partial<AbsoluteRequest> = {}): AbsoluteRequest {
  return { id: 'lev-1', direction, leverage, notionalMicroUsd: 100 * USD,
    slPrice: (direction === 'LONG' ? 95 : 105) * USD, tpPrice: (direction === 'LONG' ? 110 : 90) * USD, horizonBars: 24, ...overrides };
}

/** place at the decision close of 100 (bar 0), fill at the open of bar 2 at 100, then run `exitBar` (index 3 = the bar after the fill bar) */
function trade(req: AbsoluteRequest, exitBar: ReturnType<typeof bar>, costs = ZERO, cash = 1_000 * USD) {
  let ledger: Ledger = createLedger(cash);
  const placed = placeOrder(ledger, req, decision, costs);
  ledger = applyLedgerEvents(ledger, placed.events);
  const filled = step(placed.order, bar(2, 100 * USD, 100 * USD + 1, 100 * USD - 1, 100 * USD), costs);
  ledger = applyLedgerEvents(ledger, filled.events);
  const closed = step(filled.order, exitBar, costs);
  return { placed, filled, closed, ledger: applyLedgerEvents(ledger, closed.events), cash };
}

describe('T-PD-27 leveraged paper positions', () => {
  it('A2: the margin is taken from cash; notional = margin × leverage; the result scales with notional and is negated for a short', () => {
    const long = trade(request('LONG', 5), bar(3, 100 * USD, 110 * USD, 99 * USD, 105 * USD));
    // 100 margin at 5x buys 500 of notional: 5 SOL at 100. Target 110: +10 × 5 = +50.
    expect(long.filled.order).toMatchObject({ status: 'OPEN', entry: { qtyNano: 5_000_000_000, collateralMicroUsd: 100 * USD, leverage: 5 } });
    expect(long.closed.order).toMatchObject({ status: 'CLOSED', exit: { reason: 'TP' }, settlement: { grossPnl: 50 * USD, netPnl: 50 * USD } });
    expect(long.ledger).toMatchObject({ cashMicroUsd: long.cash + 50 * USD, realizedPnlMicroUsd: 50 * USD });
    const short = trade(request('SHORT', 5), bar(3, 100 * USD, 101 * USD, 90 * USD, 92 * USD));
    expect(short.closed.order).toMatchObject({ exit: { reason: 'TP' }, settlement: { grossPnl: 50 * USD } }); // 100 → 90 on 5 SOL short
    const shortStop = trade(request('SHORT', 5), bar(3, 100 * USD, 106 * USD, 99 * USD, 104 * USD));
    expect(shortStop.closed.order).toMatchObject({ exit: { reason: 'SL' }, settlement: { grossPnl: -25 * USD } }); // 100 → 105
  });

  it('A2: fees are charged on the notional at the existing rate', () => {
    const costs = { ...ZERO, feeBpsPerSide: 100 };
    const size = sizePosition(100 * USD, 100 * USD, 100, 5)!;
    // collateral (notional / 5) + 1% of notional fits 100: notional ≤ 476.19
    expect(size.collateralMicroUsd + size.entryFeeMicroUsd).toBeLessThanOrEqual(100 * USD);
    const notional = size.qtyNano / 10; // micro-USD: qty (nano) × 100 USD / 1e9
    expect(size.entryFeeMicroUsd).toBe(Math.floor(notional / 100));
    expect(notional).toBeGreaterThan(476 * USD);
    expect(notional).toBeLessThan(476_200_000);
    const t = trade(request('LONG', 5), bar(3, 100 * USD, 110 * USD, 99 * USD, 105 * USD), costs);
    const s = (t.closed.order as any).settlement;
    expect(s.exitFeeMicroUsd).toBe(Math.floor(size.qtyNano * 0.11 / 100)); // 1% of the notional at exit (qty × 110 USD)
    // at 1x the sizing is unchanged: collateral is the whole notional
    expect(sizePosition(101 * USD, 100 * USD, 100)).toEqual(sizePosition(101 * USD, 100 * USD, 100, 1));
  });

  it('A3: a short has its stop above the entry and its target below', () => {
    expect(() => placeOrder(createLedger(1_000 * USD), request('SHORT', 3, { slPrice: 95 * USD, tpPrice: 110 * USD }), decision, ZERO)).toThrow(/bracket/);
    expect(placeOrder(createLedger(1_000 * USD), request('SHORT', 3), decision, ZERO).order.status).toBe('PENDING');
  });

  it('A4: liquidation price is entry × (1 − 1/L) long and entry × (1 + 1/L) short; none at 1x', () => {
    expect(liquidationPrice('LONG', 100 * USD, 5)).toBe(80 * USD);
    expect(liquidationPrice('SHORT', 100 * USD, 5)).toBe(120 * USD);
    expect(liquidationPrice('LONG', 100 * USD, 10)).toBe(90 * USD);
    expect(liquidationPrice('SHORT', 100 * USD, 2)).toBe(150 * USD);
    expect(liquidationPrice('LONG', 100 * USD, 1)).toBeNull();
    expect(liquidationPrice('SHORT', 100 * USD, 1)).toBe(200 * USD); // T-PD-30: only a 1x long has none
    expect(liquidationPrice('LONG', 7, 3)).toBe(5); // 4.67 rounds toward the entry
    expect(liquidationPrice('SHORT', 7, 3)).toBe(9); // 9.33 rounds toward the entry
  });

  it('A4: a bar that opens beyond liquidation closes there as LIQUIDATED, and the loss is capped at the margin', () => {
    const long = trade(request('LONG', 5), bar(3, 50 * USD, 52 * USD, 45 * USD, 50 * USD));
    expect(long.filled.order).toMatchObject({ entry: { liquidationPrice: 80 * USD } });
    expect(long.closed.order).toMatchObject({ exit: { reason: 'LIQUIDATED', reference: 80 * USD }, exitPrice: 80 * USD, settlement: { netPnl: -100 * USD } });
    expect(long.ledger).toMatchObject({ cashMicroUsd: long.cash - 100 * USD, realizedPnlMicroUsd: -100 * USD });
    const short = trade(request('SHORT', 5), bar(3, 200 * USD, 210 * USD, 190 * USD, 200 * USD), { ...ZERO, feeBpsPerSide: 10 });
    expect(short.closed.order).toMatchObject({ exit: { reason: 'LIQUIDATED', reference: 120 * USD } });
    const lost = -(short.closed.order as any).settlement.netPnl;
    expect(lost).toBe(100 * USD); // the whole margin (collateral + entry fee), never more
    // a gap after a missing bar liquidates the same way
    const gap = trade(request('LONG', 5), bar(5, 60 * USD, 61 * USD, 59 * USD, 60 * USD));
    expect(gap.closed.order).toMatchObject({ exit: { reason: 'LIQUIDATED', reference: 80 * USD } });
  });

  it('A5: a stop at or beyond the liquidation price is refused (checked at the decision close, and again at the fill)', () => {
    const l = createLedger(1_000 * USD);
    expect(() => placeOrder(l, request('LONG', 5, { slPrice: 80 * USD }), decision, ZERO)).toThrow(/liquidation/);
    expect(() => placeOrder(l, request('LONG', 5, { slPrice: 79 * USD }), decision, ZERO)).toThrow(/liquidation/);
    expect(() => placeOrder(l, request('SHORT', 5, { slPrice: 120 * USD }), decision, ZERO)).toThrow(/liquidation/);
    expect(placeOrder(l, request('LONG', 5, { slPrice: 80 * USD + 1 }), decision, ZERO).order.status).toBe('PENDING');
    // the fill opens higher: the same stop is now beyond the fill's liquidation price, so the order is cancelled, not opened
    const placed = placeOrder(l, request('LONG', 5, { slPrice: 81 * USD }), decision, ZERO);
    const filled = step(placed.order, bar(2, 101 * USD + 300_000, 102 * USD, 100 * USD, 101 * USD), ZERO);
    expect(filled.order).toMatchObject({ status: 'CANCELLED', reason: 'BARRIERS_AT_FILL' }); // liquidation 81.04 at the fill: 81 is beyond it
    expect(filled.events).toEqual([{ type: 'RELEASE', orderId: 'lev-1' }]);
  });

  it('A6: inside one bar the stop comes first; a bar reaching both the stop and liquidation closes at the stop', () => {
    const long = trade(request('LONG', 5), bar(3, 99 * USD, 100 * USD, 70 * USD, 75 * USD));
    expect(long.closed.order).toMatchObject({ exit: { reason: 'SL', reference: 95 * USD }, settlement: { grossPnl: -25 * USD } });
    const short = trade(request('SHORT', 5), bar(3, 101 * USD, 130 * USD, 100 * USD, 125 * USD));
    expect(short.closed.order).toMatchObject({ exit: { reason: 'SL', reference: 105 * USD } });
  });

  it('A7: loss at the stop is the move on the real quantity plus both fees', () => {
    const pos = (direction: Direction, leverage: number, feeBpsPerSide: number) =>
      ({ ...sizePosition(100 * USD, 100 * USD, feeBpsPerSide, leverage)!, entryPrice: 100 * USD, direction, feeBpsPerSide, leverage });
    expect(lossAtStop(pos('LONG', 5, 0), 95 * USD, 0)).toBe(25 * USD);
    expect(lossAtStop(pos('SHORT', 3, 0), 104 * USD, 0)).toBe(12 * USD); // a short's stop above
    expect(lossAtStop(pos('LONG', 1, 0), 95 * USD, 0)).toBe(5 * USD);
    // it is what the engine books when the stop is hit, fees and fill cost included
    const costs = { feeBpsPerSide: 10, halfSpreadBps: 5, slippageBpsPerSide: 10 };
    const t = trade(request('LONG', 5), bar(3, 100 * USD, 100_500_000, 94 * USD, 94 * USD), costs);
    const entry = (t.filled.order as any).entry;
    expect(t.closed.order).toMatchObject({ exit: { reason: 'SL' } });
    expect(lossAtStop(entry, 95 * USD, 15)).toBe(-(t.closed.order as any).settlement.netPnl);
  });

  it('T-PD-30 (Codex): $100 margin, 10x, 1% stop costs about $14.80 with the configured costs, so a $10 limit refuses it', () => {
    const costs = { feeBpsPerSide: 10, halfSpreadBps: 5, slippageBpsPerSide: 10 };
    const long = estimateLossAtStop('LONG', 100 * USD, 10, 100 * USD, 99 * USD, costs);
    const short = estimateLossAtStop('SHORT', 100 * USD, 10, 100 * USD, 101 * USD, costs);
    expect(long).toBeGreaterThan(14_700_000);
    expect(long).toBeLessThan(14_900_000);
    expect(short).toBeGreaterThan(14_800_000);
    expect(short).toBeLessThan(15_000_000);
    expect(long > 10 * USD && short > 10 * USD).toBe(true);
    // the same number the engine books at a stop exit after a fill at that reference
    const t = trade(request('LONG', 10, { slPrice: 99 * USD, tpPrice: 102 * USD }), bar(3, 100 * USD, 100_100_000, 98 * USD, 98 * USD), costs);
    expect(-(t.closed.order as any).settlement.netPnl).toBe(long);
  });

  it('T-PD-30: the plan limit refuses at placement and cancels before opening (PLAN_LOSS_EXCEEDED) if the real fill exceeds it', () => {
    const costs = { feeBpsPerSide: 10, halfSpreadBps: 5, slippageBpsPerSide: 10 };
    const req = request('LONG', 10, { slPrice: 99 * USD, tpPrice: 102 * USD, maxLossMicroUsd: 10 * USD });
    expect(() => placeOrder(createLedger(1_000 * USD), req, decision, costs)).toThrow(/plan limit/);
    const est = estimateLossAtStop('LONG', 100 * USD, 10, 100 * USD, 99 * USD, costs);
    expect(placeOrder(createLedger(1_000 * USD), { ...req, maxLossMicroUsd: est }, decision, costs).order.status).toBe('PENDING');
    // accepted at exactly the estimate, then the market opens higher: the stop is further away at the real fill, so it is cancelled
    let ledger = createLedger(1_000 * USD);
    const placed = placeOrder(ledger, { ...req, maxLossMicroUsd: est }, decision, costs);
    ledger = applyLedgerEvents(ledger, placed.events);
    const filled = step(placed.order, bar(2, 100_200_000, 100_300_000, 100_100_000, 100_200_000), costs);
    expect(filled.order).toMatchObject({ status: 'CANCELLED', reason: 'PLAN_LOSS_EXCEEDED' });
    expect(applyLedgerEvents(ledger, filled.events)).toMatchObject({ cashMicroUsd: 1_000 * USD, reservation: null });
  });

  it('T-PD-30 sizing: notional = margin × L / (1 + fee × L); at 125x a $100 margin fills $11,111.11', () => {
    expect(positionNotionalMicroUsd(100 * USD, 125, 10)).toBe(11_111_111_111);
    expect(positionNotionalMicroUsd(100 * USD, 1, 0)).toBe(100 * USD);
    for (const lev of [1, 5, 10, 125]) {
      const size = sizePosition(100 * USD, 100 * USD, 10, lev)!;
      const filled = size.qtyNano / 10; // micro-USD at 100
      expect(Math.abs(filled - positionNotionalMicroUsd(100 * USD, lev, 10))).toBeLessThanOrEqual(100); // within one nano-unit × 100
      expect(size.collateralMicroUsd + size.entryFeeMicroUsd).toBeLessThanOrEqual(100 * USD);
    }
  });

  it('T-PD-30: a 1x short liquidates at twice its entry; a 1x long never does', () => {
    const s = trade(request('SHORT', 1, { slPrice: 150 * USD, tpPrice: 90 * USD }), bar(3, 250 * USD, 251 * USD, 249 * USD, 250 * USD));
    expect((s.filled.order as any).entry.liquidationPrice).toBe(200 * USD);
    expect(s.closed.order).toMatchObject({ exitPrice: 200 * USD, exit: { reason: 'LIQUIDATED', reference: 200 * USD }, settlement: { netPnl: -100 * USD } });
    expect(() => placeOrder(createLedger(1_000 * USD), request('SHORT', 1, { slPrice: 200 * USD }), decision, ZERO)).toThrow(/liquidation/);
    const l = trade(request('LONG', 1), bar(3, 1, 2, 1, 1)); // opens at almost zero
    expect((l.filled.order as any).entry.liquidationPrice).toBeNull();
    expect((l.closed.order as any).exit.reason).not.toBe('LIQUIDATED');
  });

  it('T-PD-30: LIQUIDATED settles at exactly the rounded liquidation price, with no further fill cost (125x short)', () => {
    const costs = { feeBpsPerSide: 10, halfSpreadBps: 5, slippageBpsPerSide: 10 };
    const t = trade(request('SHORT', 125, { slPrice: 100_200_000, tpPrice: 99 * USD }), bar(3, 101 * USD, 101_100_000, 100_900_000, 101 * USD), costs);
    const entry = (t.filled.order as any).entry;
    expect(entry.entryPrice).toBe(99_850_000); // 100 sold with 15 bps of cost
    const liq = Math.floor(99_850_000 * 126 / 125);
    expect(entry.liquidationPrice).toBe(liq);
    expect(t.closed.order).toMatchObject({ exitPrice: liq, exit: { reason: 'LIQUIDATED', reference: liq } });
    expect(-(t.closed.order as any).settlement.netPnl).toBeLessThanOrEqual(100 * USD);
  });

  it('125x: the maths holds at the founder\'s maximum leverage', () => {
    expect(liquidationPrice('LONG', 100 * USD, 125)).toBe(99_200_000); // 100 × 124/125
    expect(liquidationPrice('SHORT', 100 * USD, 125)).toBe(100_800_000); // 100 × 126/125
    expect(() => placeOrder(createLedger(1_000 * USD), request('LONG', 126), decision, ZERO)).toThrow(/at most 125/);
    // 100 margin at 125x: 12,500 notional, 125 units at 100
    const req = request('LONG', 125, { slPrice: 99_500_000, tpPrice: 101 * USD });
    expect(() => placeOrder(createLedger(1_000 * USD), { ...req, slPrice: 99_200_000 }, decision, ZERO)).toThrow(/liquidation/);
    const win = trade(req, bar(3, 100 * USD, 101 * USD, 99_600_000, 100_500_000));
    expect(win.filled.order).toMatchObject({ entry: { qtyNano: 125_000_000_000, collateralMicroUsd: 100 * USD, liquidationPrice: 99_200_000 } });
    expect(win.closed.order).toMatchObject({ exit: { reason: 'TP' }, settlement: { grossPnl: 125 * USD } }); // +1% × 12,500
    const stop = trade(req, bar(3, 100 * USD, 100_100_000, 99_300_000, 99_400_000));
    expect(stop.closed.order).toMatchObject({ exit: { reason: 'SL', reference: 99_500_000 }, settlement: { grossPnl: -62_500_000 } });
    const liq = trade(req, bar(3, 90 * USD, 91 * USD, 89 * USD, 90 * USD)); // opens 10% lower: far beyond liquidation
    expect(liq.closed.order).toMatchObject({ exit: { reason: 'LIQUIDATED', reference: 99_200_000 }, settlement: { netPnl: -100 * USD } });
    expect(liq.ledger).toMatchObject({ cashMicroUsd: liq.cash - 100 * USD });
    const shortReq = request('SHORT', 125, { slPrice: 100_500_000, tpPrice: 99 * USD });
    const shortLiq = trade(shortReq, bar(3, 110 * USD, 111 * USD, 109 * USD, 110 * USD), { ...ZERO, feeBpsPerSide: 10 });
    expect(shortLiq.closed.order).toMatchObject({ exit: { reason: 'LIQUIDATED', reference: 100_800_000 } });
    expect(-(shortLiq.closed.order as any).settlement.netPnl).toBe(100 * USD); // never more than the margin
    // with the backend's 0.1% fee the entry fee comes out of the margin too: notional = margin × L / (1 + L × 0.001)
    const sized = sizePosition(100 * USD, 100 * USD, 10, 125)!;
    expect(sized.collateralMicroUsd + sized.entryFeeMicroUsd).toBeLessThanOrEqual(100 * USD);
    expect(sized.qtyNano / 10).toBeGreaterThan(11_111 * USD);
    expect(lossAtStop({ ...sizePosition(100 * USD, 100 * USD, 0, 125)!, entryPrice: 100 * USD, direction: 'LONG', feeBpsPerSide: 0, leverage: 125 }, 99_500_000, 0)).toBe(62_500_000);
  });

  it('positions stored before leverage existed settle as 1x', () => {
    const t = trade(request('LONG', 1), bar(3, 100 * USD, 110 * USD, 99 * USD, 105 * USD));
    expect((t.filled.order as any).entry.leverage).toBeUndefined();
    expect((t.filled.order as any).entry.liquidationPrice).toBeNull();
    expect(t.closed.order).toMatchObject({ settlement: { grossPnl: 10 * USD } }); // 1 SOL
  });
});
