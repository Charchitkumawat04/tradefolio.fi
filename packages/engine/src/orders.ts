import { advance, checkNextBar, createClock } from './execution.js';
import type { Clock, Entry, ExecutionState } from './execution.js';
import { assertLeverage, estimateLossAtStop, integerFill, liquidationPrice, lossAtStop, settlePosition, sizePosition } from './ledger.js';
import type { Ledger, LedgerEvent, OpenPosition, Settlement } from './ledger.js';
import type { AbsoluteBarriers, Bar, Costs, ExecutionOptions, TradeTerms } from './types.js';
import { assertCosts, BPS, brackets, checked, integer } from './validation.js';

type PaperBarriers = (AbsoluteBarriers & { readonly slBps?: never; readonly tpBps?: never }) | {
  readonly slBps: number;
  readonly tpBps: number;
  readonly slPrice?: never;
  readonly tpPrice?: never;
};

export type OrderRequest = TradeTerms & PaperBarriers & ExecutionOptions & {
  readonly id: string;
  /** The margin taken from paper cash (T-PD-27); the position's notional is about margin × leverage. */
  readonly notionalMicroUsd: number;
  /** 1 to 125 (T-PD-27). */
  readonly leverage: number;
  /** T-PD-30 finding 2: the plan's most a trade may lose. The loss at the stop may not exceed it at placement or at the fill. */
  readonly maxLossMicroUsd?: number;
};

/** T-PD-27: a stop must be strictly nearer to the reference than its liquidation price (none at 1x). */
export function stopBeforeLiquidation(direction: TradeTerms['direction'], reference: number, stop: number, leverage: number): boolean {
  const liq = liquidationPrice(direction, reference, leverage);
  return liq === null || (direction === 'LONG' ? stop > liq : stop < liq);
}

type PaperEntry = Entry & OpenPosition;
type Phase = ExecutionState<PaperEntry>;

export type PaperOrder = {
  readonly context: { readonly request: OrderRequest; readonly clock: Clock; readonly costs: Costs };
  readonly lastBar: Bar;
  readonly manualCloseTs?: number;
} & (Exclude<Phase, { status: 'CLOSED' }> | (Extract<Phase, { status: 'CLOSED' }> & {
  readonly exitPrice: number;
  readonly settlement: Settlement;
}));

type Change = { readonly order: PaperOrder; readonly events: readonly LedgerEvent[] };

export function placeOrder(ledger: Ledger, request: OrderRequest, decisionBar: Bar, costs: Costs): Change {
  const clock = createClock(decisionBar, request, request);
  assertCosts(costs);
  integer(request.notionalMicroUsd, 1, 'notional');
  if (!request.id.trim()) throw new RangeError('order ID is required');
  assertLeverage(request.leverage);
  if (ledger.reservation !== null) throw new RangeError('one pending or open order allowed');
  if (request.notionalMicroUsd > ledger.cashMicroUsd) throw new RangeError('insufficient cash');
  if (request.slPrice !== undefined || request.tpPrice !== undefined) {
    if (request.slBps !== undefined || request.tpBps !== undefined) throw new RangeError('choose one barrier representation');
    integer(request.slPrice!, 1, 'slPrice');
    integer(request.tpPrice!, 1, 'tpPrice');
    if (!brackets(request.direction, decisionBar.c, request.slPrice!, request.tpPrice!)) {
      throw new RangeError('absolute barriers must bracket decision close');
    }
    if (!stopBeforeLiquidation(request.direction, decisionBar.c, request.slPrice!, request.leverage)) {
      throw new RangeError('stop is at or beyond the liquidation price');
    }
    if (request.maxLossMicroUsd !== undefined) {
      integer(request.maxLossMicroUsd, 0, 'maxLossMicroUsd');
      if (estimateLossAtStop(request.direction, request.notionalMicroUsd, request.leverage, decisionBar.c, request.slPrice!, costs) > request.maxLossMicroUsd) {
        throw new RangeError('loss at the stop exceeds the plan limit');
      }
    }
  } else {
    integer(request.slBps!, 1, 'slBps');
    integer(request.tpBps!, 1, 'tpBps');
    if (request.direction === 'LONG' ? request.slBps! >= BPS : request.tpBps! >= BPS) {
      throw new RangeError('percentage barriers must produce positive references');
    }
  }
  return { order: { status: 'PENDING', lastBar: { ...decisionBar }, context: { request: { ...request }, clock, costs: { ...costs } } },
    events: [{ type: 'RESERVE', orderId: request.id, budgetMicroUsd: request.notionalMicroUsd,
      direction: request.direction, feeBpsPerSide: costs.feeBpsPerSide, ...(request.leverage === 1 ? {} : { leverage: request.leverage }) }] };
}

export function requestManualClose(order: PaperOrder, requestedTs: number): PaperOrder {
  if (order.status !== 'OPEN') throw new RangeError('manual close requires an open order');
  if (order.manualCloseTs !== undefined) return order;
  integer(requestedTs, order.lastBar.closeTs, 'manual close request timestamp');
  return { ...order, manualCloseTs: requestedTs };
}

export function step(order: PaperOrder, bar: Bar, costs: Costs): Change {
  const { context, lastBar, manualCloseTs } = order;
  const { clock, request } = context;
  if (!checkNextBar(bar, lastBar, clock.intervalSeconds)) return { order, events: [] };
  if (context.costs.feeBpsPerSide !== costs.feeBpsPerSide || context.costs.halfSpreadBps !== costs.halfSpreadBps
    || context.costs.slippageBpsPerSide !== costs.slippageBpsPerSide) throw new RangeError('order costs cannot change');
  if (order.status === 'CLOSED' || order.status === 'CANCELLED') return { order: { ...order, lastBar: { ...bar } }, events: [] };
  const orderId = request.id;
  const buy = request.direction === 'LONG';
  const friction = costs.halfSpreadBps + costs.slippageBpsPerSide;
  const next = advance(order, bar, lastBar, clock, request, (entryBar) => {
    const entryPrice = integerFill(entryBar.o, buy, friction);
    if (entryPrice === 0) return 'SIZE_TOO_SMALL';
    let slPrice = request.slPrice;
    let tpPrice = request.tpPrice;
    if (slPrice === undefined || tpPrice === undefined) {
      const scale = BigInt(BPS);
      const stop = BigInt(entryPrice) * (scale + (buy ? -1n : 1n) * BigInt(request.slBps!));
      const target = BigInt(entryPrice) * (scale + (buy ? 1n : -1n) * BigInt(request.tpBps!));
      slPrice = checked((stop + (buy ? scale - 1n : 0n)) / scale, 'stop');
      tpPrice = checked((target + (buy ? scale - 1n : 0n)) / scale, 'target');
    }
    const leverage = request.leverage ?? 1; // orders stored before T-PD-27 carry 1
    if (!brackets(request.direction, entryPrice, slPrice, tpPrice)) return 'BARRIERS_AT_FILL';
    if (!stopBeforeLiquidation(request.direction, entryPrice, slPrice, leverage)) return 'BARRIERS_AT_FILL';
    const size = sizePosition(request.notionalMicroUsd, entryPrice, costs.feeBpsPerSide, leverage);
    if (size === null) return 'SIZE_TOO_SMALL';
    // T-PD-30 finding 2: cancel before opening if the real fill would lose more at the stop than the plan allows
    if (request.maxLossMicroUsd !== undefined && lossAtStop({ ...size, entryPrice, direction: request.direction, feeBpsPerSide: costs.feeBpsPerSide, leverage },
      slPrice, friction) > request.maxLossMicroUsd) return 'PLAN_LOSS_EXCEEDED';
    return { ...size, entryPrice, slPrice, tpPrice, entryTs: entryBar.openTs,
      direction: request.direction, feeBpsPerSide: costs.feeBpsPerSide,
      ...(leverage === 1 ? {} : { leverage }), liquidationPrice: liquidationPrice(request.direction, entryPrice, leverage) };
  }, manualCloseTs);
  const events: LedgerEvent[] = [];
  if (next.opened !== undefined) events.push({ type: 'OPEN', orderId, entryPrice: next.opened.entryPrice });
  const state = next.state;
  const base = { context, lastBar: { ...bar }, ...(manualCloseTs === undefined ? {} : { manualCloseTs }) };
  if (state.status === 'CANCELLED') events.push({ type: 'RELEASE', orderId });
  if (state.status === 'CLOSED') {
    // T-PD-30 finding 4: a liquidation settles at exactly the (rounded) liquidation price, with no further fill cost
    const exitPrice = state.exit.reason === 'LIQUIDATED' ? state.exit.reference : integerFill(state.exit.reference, !buy, friction);
    events.push({ type: 'CLOSE', orderId, exitPrice });
    return { order: { ...state, ...base, exitPrice, settlement: settlePosition(state.entry, exitPrice) }, events };
  }
  return { order: { ...state, ...base }, events };
}
