export interface Bar {
  readonly openTs: number;
  readonly closeTs: number;
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
  readonly v: number | null;
  readonly valid: boolean;
}

export type Direction = 'LONG' | 'SHORT';
export type SameBarRule = 'STOP_FIRST' | 'TARGET_FIRST';
/** LIQUIDATED (T-PD-27): a leveraged paper position whose exit reference reached its liquidation price; closed at that price. */
export type ExitReason = 'TP' | 'SL' | 'TIMEOUT' | 'MANUAL' | 'GAP' | 'LIQUIDATED';
export type NoFillReason = 'INVALID_ENTRY_BAR' | 'MISSING_ENTRY_BAR' | 'ENTRY_NOT_OBSERVED'
  | 'BARRIERS_AT_FILL' | 'SIZE_TOO_SMALL' | 'PLAN_LOSS_EXCEEDED';

export interface Costs {
  readonly feeBpsPerSide: number;
  readonly halfSpreadBps: number;
  readonly slippageBpsPerSide: number;
}

export interface ExecutionOptions {
  readonly intervalSeconds?: number;
  readonly entryDelayBars?: number;
  readonly sameBarRule?: SameBarRule;
}

export interface TradeTerms {
  readonly direction: Direction;
  readonly horizonBars: number;
}

export type AbsoluteBarriers = {
  readonly slPrice: number;
  readonly tpPrice: number;
  readonly slPct?: never;
  readonly tpPct?: never;
};

export type TradeSpec = TradeTerms & (AbsoluteBarriers | {
  readonly slPct: number;
  readonly tpPct: number;
  readonly slPrice?: never;
  readonly tpPrice?: never;
});

export interface TradeResult {
  readonly status: 'CLOSED';
  readonly decisionTs: number;
  readonly entryTs: number;
  readonly entryPrice: number;
  readonly slPrice: number;
  readonly tpPrice: number;
  readonly exitTs: number;
  readonly exitPrice: number;
  readonly exitReason: ExitReason;
  readonly grossPnl: number;
  readonly fees: number;
  readonly netPnl: number;
  readonly netReturn: number;
  readonly r: number;
}

export type SimulationResult = TradeResult | {
  readonly status: 'NO_FILL';
  readonly decisionTs: number;
  readonly scheduledEntryTs: number;
  readonly resolvedTs: number | null;
  readonly reason: NoFillReason;
} | {
  readonly status: 'UNRESOLVED';
  readonly decisionTs: number;
  readonly entryTs: number;
  readonly entryPrice: number;
  readonly slPrice: number;
  readonly tpPrice: number;
  readonly lastObservedCloseTs: number;
  readonly gapPending: boolean;
};
