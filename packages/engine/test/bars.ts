import type { Bar, Costs } from '../src/index.js';

export const HOUR = 3600;
export const ZERO: Costs = { feeBpsPerSide: 0, halfSpreadBps: 0, slippageBpsPerSide: 0 };

export function bar(index: number, open: number, high: number, low: number, close: number, valid = true,
  volume: number | null = null): Bar {
  return { openTs: index * HOUR, closeTs: (index + 1) * HOUR, o: open, h: high, l: low, c: close, v: volume, valid };
}
