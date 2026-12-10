import type { Bar, Costs, Direction, TradeTerms } from './types.js';

export const HOUR = 3600;
export const BPS = 10_000;

export function integer(value: number, minimum: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new RangeError(`${name} must be a safe integer >= ${minimum}`);
  }
}

export function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite`);
  return value;
}

export function checked(value: bigint, name: string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new RangeError(`${name} exceeds safe integer range`);
  return result;
}

export function assertBar(bar: Bar, intervalSeconds: number): void {
  integer(bar.openTs, 0, 'bar.openTs');
  integer(bar.closeTs, 1, 'bar.closeTs');
  if (bar.closeTs - bar.openTs !== intervalSeconds || bar.openTs % intervalSeconds !== 0) {
    throw new RangeError('bar must occupy one grid interval');
  }
  if (typeof bar.valid !== 'boolean') throw new TypeError('bar.valid must be boolean');
  if (bar.v !== null && (finite(bar.v, 'bar.v') < 0)) throw new RangeError('bar.v must be nonnegative');
  for (const price of [bar.o, bar.h, bar.l, bar.c]) integer(price, bar.valid ? 1 : 0, 'bar price');
  if (!bar.valid) return;
  if (bar.l > Math.min(bar.o, bar.c) || bar.h < Math.max(bar.o, bar.c)) {
    throw new RangeError('invalid OHLC range');
  }
}

export function isUsableBar(bar: Bar): boolean {
  return bar.valid && !(bar.o === bar.h && bar.o === bar.l && bar.o === bar.c);
}

export function assertCosts(costs: Costs): void {
  for (const [name, rate] of Object.entries({
    feeBpsPerSide: costs.feeBpsPerSide,
    halfSpreadBps: costs.halfSpreadBps,
    slippageBpsPerSide: costs.slippageBpsPerSide,
  })) integer(rate, 0, name);
  if (costs.feeBpsPerSide >= BPS || costs.halfSpreadBps + costs.slippageBpsPerSide >= BPS) {
    throw new RangeError('fee and combined spread/slippage must each be below 10000 bps');
  }
}

export function assertTerms(terms: TradeTerms): void {
  if (terms.direction !== 'LONG' && terms.direction !== 'SHORT') throw new RangeError('invalid direction');
  integer(terms.horizonBars, 1, 'horizonBars');
}

export function brackets(direction: Direction, entry: number, stop: number, target: number): boolean {
  return Number.isFinite(stop) && Number.isFinite(target) && stop > 0 && target > 0
    && (direction === 'LONG' ? stop < entry && entry < target : target < entry && entry < stop);
}
