import { checkNextBar } from './execution.js';
import type { Bar } from './types.js';
import { assertBar, HOUR, integer, isUsableBar } from './validation.js';

type Series = readonly Bar[];
type Output = (number | null)[];

function runs(bars: Series, intervalSeconds: number,
  evaluate: (from: number, to: number, output: Output) => void,
  ready: (bar: Bar) => boolean = () => true): Output {
  integer(intervalSeconds, 1, 'intervalSeconds');
  const output: Output = Array.from({ length: bars.length }, () => null);
  let from = 0;
  for (let index = 0; index < bars.length; index++) {
    const bar = bars[index]!;
    const previous = bars[index - 1];
    if (previous === undefined) assertBar(bar, intervalSeconds);
    else if (!checkNextBar(bar, previous, intervalSeconds)) throw new RangeError('duplicate indicator bar');
    if (previous !== undefined && bar.openTs !== previous.closeTs) {
      evaluate(from, index, output);
      from = index;
    }
    if (!isUsableBar(bar) || !ready(bar)) {
      evaluate(from, index, output);
      from = index + 1;
    }
  }
  evaluate(from, bars.length, output);
  return output;
}

export function sma(bars: Series, window: number, intervalSeconds = HOUR): Output {
  integer(window, 1, 'window');
  return runs(bars, intervalSeconds, (from, to, output) => {
    let sum = 0;
    for (let index = from; index < to; index++) {
      sum += bars[index]!.c;
      if (index - from >= window) sum -= bars[index - window]!.c;
      if (index - from >= window - 1) output[index] = sum / window;
    }
  });
}

function smoothing(bars: Series, window: number, intervalSeconds: number, alpha: number,
  measure: (bar: Bar, previous: Bar | undefined) => number): Output {
  integer(window, 1, 'window');
  return runs(bars, intervalSeconds, (from, to, output) => {
    let sum = 0;
    let average = 0;
    for (let index = from; index < to; index++) {
      const value = measure(bars[index]!, index === from ? undefined : bars[index - 1]!);
      if (index - from < window) {
        sum += value;
        if (index - from !== window - 1) continue;
        average = sum / window;
      } else average += alpha * (value - average);
      output[index] = average;
    }
  });
}

export function ema(bars: Series, window: number, intervalSeconds = HOUR): Output {
  return smoothing(bars, window, intervalSeconds, 2 / (window + 1), (bar) => bar.c);
}

export function rsi(bars: Series, window: number, intervalSeconds = HOUR): Output {
  integer(window, 1, 'window');
  return runs(bars, intervalSeconds, (from, to, output) => {
    let gains = 0;
    let losses = 0;
    for (let index = from + 1; index < to; index++) {
      const move = bars[index]!.c - bars[index - 1]!.c;
      const gain = Math.max(0, move);
      const loss = Math.max(0, -move);
      const count = index - from;
      if (count <= window) {
        gains += gain;
        losses += loss;
        if (count < window) continue;
        gains /= window;
        losses /= window;
      } else {
        gains += (gain - gains) / window;
        losses += (loss - losses) / window;
      }
      output[index] = gains === 0 && losses === 0 ? 50 : 100 * gains / (gains + losses);
    }
  });
}

function range(bar: Bar, previous: Bar | undefined): number {
  return previous === undefined ? bar.h - bar.l
    : Math.max(bar.h - bar.l, Math.abs(bar.h - previous.c), Math.abs(bar.l - previous.c));
}

export function trueRange(bars: Series, intervalSeconds = HOUR): Output {
  return smoothing(bars, 1, intervalSeconds, 1, range);
}

export function atr(bars: Series, window: number, intervalSeconds = HOUR): Output {
  return smoothing(bars, window, intervalSeconds, 1 / window, range);
}

function extreme(bars: Series, window: number, field: 'h' | 'l', intervalSeconds: number): Output {
  integer(window, 1, 'window');
  return runs(bars, intervalSeconds, (from, to, output) => {
    if (to - from < window) return;
    const queue: number[] = [];
    let head = 0;
    for (let index = from; index < to; index++) {
      if (head < queue.length && queue[head]! <= index - window) head++;
      const value = bars[index]![field];
      while (queue.length > head) {
        const other = bars[queue[queue.length - 1]!]![field];
        if (field === 'h' ? other > value : other < value) break;
        queue.pop();
      }
      queue.push(index);
      if (index - from >= window - 1) output[index] = bars[queue[head]!]![field];
    }
  });
}

export function highestHigh(bars: Series, window: number, intervalSeconds = HOUR): Output {
  return extreme(bars, window, 'h', intervalSeconds);
}

export function lowestLow(bars: Series, window: number, intervalSeconds = HOUR): Output {
  return extreme(bars, window, 'l', intervalSeconds);
}

export function realizedVolatility(bars: Series, window: number, intervalSeconds = HOUR): Output {
  integer(window, 3, 'volatility window');
  return runs(bars, intervalSeconds, (from, to, output) => {
    if (to - from < window) return;
    const logReturns = Array.from({ length: to - from - 1 }, (_, index) => {
      const previous = bars[from + index]!.c;
      return Math.log(bars[from + index + 1]!.c / previous);
    });
    for (let index = from + window - 1; index < to; index++) {
      const start = index - from - window + 1;
      let mean = 0;
      let squaredDeviation = 0;
      for (let offset = 0; offset < window - 1; offset++) {
        const value = logReturns[start + offset]!;
        const delta = value - mean;
        mean += delta / (offset + 1);
        squaredDeviation += delta * (value - mean);
      }
      output[index] = Math.sqrt(Math.max(0, squaredDeviation / (window - 2)));
    }
  });
}

export function percentRank(bars: Series, window: number, field: 'o' | 'h' | 'l' | 'c' | 'v' = 'c',
  intervalSeconds = HOUR): Output {
  integer(window, 2, 'percent rank window');
  if (!['o', 'h', 'l', 'c', 'v'].includes(field)) throw new RangeError('unknown percent rank field');
  return runs(bars, intervalSeconds, (from, to, output) => {
    for (let index = from + window - 1; index < to; index++) {
      const value = bars[index]![field]!;
      let rank = 0;
      for (let prior = index - window + 1; prior < index; prior++) {
        const previous = bars[prior]![field]!;
        if (previous < value) rank++;
        else if (previous === value) rank += 0.5;
      }
      output[index] = rank / (window - 1);
    }
  }, (bar) => bar[field] !== null);
}
