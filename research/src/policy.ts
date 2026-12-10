export const HOUR = 3600;
export const SEED = 341201;
export const PURGE = 25;
export const RESERVE = 26;
export const HORIZON = 24;
export const DELAY = 1;
export const RANDOM_SCHEDULES = 999;
export const REPLICATES = 10000;
export const MIN_DRAWS = 9900;
export const BONFERRONI = 0.05 / 9;
export const BLOCKS = [168, 72, 336];
export const VERSION = 'adr0002-v1';

export type Asset = 'SOL' | 'BTC' | 'ETH';
export const ASSETS = ['SOL', 'BTC', 'ETH'] as const;
export const COINS = { SOL: 'solana', BTC: 'bitcoin', ETH: 'ethereum' } as const;

const stamp = (time: string) => Date.parse(time) / 1000;
const boundaries = [
  '2020-04-10T05:00:00Z', '2021-07-01T00:00:00Z', '2022-07-01T00:00:00Z',
  '2024-01-01T00:00:00Z', '2025-07-01T00:00:00Z', '2026-12-10T08:00:00Z',
].map(stamp);

export interface Fold { name: string; from: number; to: number; embargo: number }
export const FOLDS: readonly Fold[] = ['train_1', 'train_2', 'train_3', 'validation', 'final'].map((name, index) => ({
  name, from: boundaries[index]!, to: boundaries[index + 1]!, embargo: index === 0 ? 0 : PURGE,
}));
export const DEV_END = FOLDS[3]!.to;

export interface Rule { id: string; family: 'BREAKOUT' | 'RECLAIM' | 'TREND'; window: number; sl: number; tp: number }
const families = [['B24', 'BREAKOUT', 24], ['B72', 'BREAKOUT', 72], ['R72', 'RECLAIM', 72], ['R168', 'RECLAIM', 168]] as const;
export const RULES: readonly Rule[] = families.flatMap(([name, family, window]) => [
  { id: `${name}-1`, family, window, sl: 0.01, tp: 0.015 },
  { id: `${name}-2`, family, window, sl: 0.02, tp: 0.03 },
]);

export const SCENARIOS = [
  { id: 'base', multiplier: 1, tie: 'STOP_FIRST' }, { id: '2x', multiplier: 2, tie: 'STOP_FIRST' },
  { id: '3x', multiplier: 3, tie: 'STOP_FIRST' }, { id: 'target_first', multiplier: 1, tie: 'TARGET_FIRST' },
] as const;
export type Scenario = typeof SCENARIOS[number];
export const costs = (multiple: number) => ({
  feeBpsPerSide: 10 * multiple, halfSpreadBps: 5 * multiple, slippageBpsPerSide: 10 * multiple,
});
export const eligible = (fold: Fold, close: number, window: number) => close >= fold.from + Math.max(window, fold.embargo) * HOUR
  && close < fold.to - PURGE * HOUR;
