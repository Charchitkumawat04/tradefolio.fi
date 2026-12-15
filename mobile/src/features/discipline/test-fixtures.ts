import type { TradingPlan } from './plan'

/** A complete plan used by the discipline tests. Times are the phone's local hours. */
export const PLAN: TradingPlan = {
  availableUsd: 600,
  capitalUsd: 1000,
  coins: {
    BTC: { anyTime: false, fromHour: 22, market: 'spot', on: true, toHour: 2 },
    ETH: { anyTime: true, fromHour: 9, market: 'spot', on: false, toHour: 17 },
    SOL: { anyTime: false, fromHour: 13, market: 'perp', on: true, toHour: 16 },
  },
  leverage: 5,
  marginMode: 'isolated',
  marginPerTradeUsd: 100,
  maxLossPerTradeUsd: 10,
  maxTradesPerDay: 3,
  monthlyTargetPct: 5,
  rules: [
    { id: 'r1', text: 'I enter only after the hourly candle closes' },
    { id: 'r2', text: 'I do not add to a losing trade' },
  ],
  stopLossPct: 1,
  takeProfitPct: 2,
}

/** India, the founder's zone: GMT+5:30. */
export const IST = 330
