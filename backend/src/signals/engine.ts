// The one place the backend reaches into packages/engine (imported from source, not modified).
export { atr, highestHigh, realizedVolatility, rsi, simulateTrade, sma } from "../../../packages/engine/src/index.ts";
export type { Bar, Costs, SimulationResult, TradeResult } from "../../../packages/engine/src/index.ts";
