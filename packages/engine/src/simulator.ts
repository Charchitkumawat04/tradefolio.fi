import { advance, checkNextBar, createClock } from './execution.js';
import type { Entry, ExecutionState } from './execution.js';
import type { Bar, Costs, ExecutionOptions, SimulationResult, TradeSpec } from './types.js';
import { assertCosts, BPS, brackets, finite, integer } from './validation.js';

export interface SimulationInput extends ExecutionOptions {
  readonly decisionBar: Bar;
  readonly bars: readonly Bar[];
  readonly costs: Costs;
  readonly spec: TradeSpec;
  readonly qty?: number;
  readonly manualCloseTs?: number;
}

export function simulateTrade(input: SimulationInput): SimulationResult {
  const { decisionBar, bars, spec, costs, qty = 1, manualCloseTs } = input;
  const clock = createClock(decisionBar, spec, input);
  assertCosts(costs);
  if (finite(qty, 'qty') <= 0) throw new RangeError('qty must be positive');
  if (manualCloseTs !== undefined) integer(manualCloseTs, clock.scheduledEntryTs + 1, 'manualCloseTs');
  const long = spec.direction === 'LONG';
  const absolute = spec.slPrice !== undefined || spec.tpPrice !== undefined;
  if (absolute) {
    if (spec.slPct !== undefined || spec.tpPct !== undefined) throw new RangeError('choose one barrier representation');
    integer(spec.slPrice!, 1, 'slPrice');
    integer(spec.tpPrice!, 1, 'tpPrice');
    if (!brackets(spec.direction, decisionBar.c, spec.slPrice!, spec.tpPrice!)) {
      throw new RangeError('absolute barriers must bracket decision close');
    }
  } else if (!(finite(spec.slPct!, 'slPct') > 0 && finite(spec.tpPct!, 'tpPct') > 0
    && (long ? spec.slPct! < 1 : spec.tpPct! < 1))) {
    throw new RangeError('percentage barriers must produce positive references');
  }
  const friction = (costs.halfSpreadBps + costs.slippageBpsPerSide) / BPS;
  const fee = costs.feeBpsPerSide / BPS;
  const enter = (bar: Bar) => {
    const entryPrice = bar.o * (long ? 1 + friction : 1 - friction);
    const slPrice = absolute ? spec.slPrice! : entryPrice * (long ? 1 - spec.slPct! : 1 + spec.slPct!);
    const tpPrice = absolute ? spec.tpPrice! : entryPrice * (long ? 1 + spec.tpPct! : 1 - spec.tpPct!);
    if (!brackets(spec.direction, entryPrice, slPrice, tpPrice)) return 'BARRIERS_AT_FILL' as const;
    return { entryPrice, slPrice, tpPrice, entryTs: bar.openTs };
  };

  let state: ExecutionState<Entry> = { status: 'PENDING' };
  let previous = decisionBar;
  for (const bar of bars) {
    if (!checkNextBar(bar, previous, clock.intervalSeconds)) continue;
    state = advance(state, bar, previous, clock, spec, enter, manualCloseTs).state;
    previous = bar;
    if (state.status === 'CLOSED' || state.status === 'CANCELLED') break;
  }
  const { decisionTs, scheduledEntryTs } = clock;
  if (state.status === 'PENDING' || state.status === 'CANCELLED') {
    return { status: 'NO_FILL', decisionTs, scheduledEntryTs,
      resolvedTs: state.status === 'PENDING' ? null
        : state.reason === 'MISSING_ENTRY_BAR' ? previous.openTs : previous.closeTs,
      reason: state.status === 'PENDING' ? 'ENTRY_NOT_OBSERVED' : state.reason };
  }
  const { entry } = state;
  if (state.status === 'OPEN') {
    return { status: 'UNRESOLVED', decisionTs, ...entry,
      lastObservedCloseTs: previous.closeTs, gapPending: state.gapPending };
  }
  const { exit } = state;
  const exitPrice = exit.reference * (long ? 1 - friction : 1 + friction);
  const grossPerSol = long ? exitPrice - entry.entryPrice : entry.entryPrice - exitPrice;
  const feesPerSol = entry.entryPrice * fee + exitPrice * fee;
  const netPerSol = grossPerSol - feesPerSol;
  const grossPnl = finite(qty * grossPerSol, 'gross P&L');
  const fees = finite(qty * feesPerSol, 'fees');
  const netPnl = finite(grossPnl - fees, 'net P&L');
  const netReturn = finite(netPerSol / (entry.entryPrice * (1 + fee)), 'net return');
  const r = finite(netPerSol / Math.abs(entry.entryPrice - entry.slPrice), 'net R');
  return { status: 'CLOSED', decisionTs, ...entry, exitTs: exit.ts, exitPrice, exitReason: exit.reason,
    grossPnl, fees, netPnl, netReturn, r };
}
