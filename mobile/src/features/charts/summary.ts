import type { Candle } from '@/features/data/api'
import { usd, utcShort } from '@/features/data/format'

export function seriesStats(candles: Candle[]) {
  if (!candles.length) return null
  const first = candles[0]
  const last = candles[candles.length - 1]
  let high = -Infinity
  let low = Infinity
  for (const c of candles) {
    if (c.h > high) high = c.h
    if (c.l < low) low = c.l
  }
  const changePct = ((last.c - first.o) / first.o) * 100
  return { changePct, close: last.c, first, high, last, low, open: first.o }
}

// Plain-language summary used as the chart's accessibilityLabel and as visible text.
export function chartSummary(pair: string, candles: Candle[], live?: { price: number } | null) {
  const s = seriesStats(candles)
  if (!s) return `${pair}: no completed candles available.`
  const hours = candles.length
  const dir = s.changePct > 0.05 ? 'rose' : s.changePct < -0.05 ? 'fell' : 'was roughly flat'
  const parts = [
    `${pair}, ${hours} hourly candles from ${utcShort(s.first.open_ts)} to ${utcShort(s.last.close_ts)} UTC.`,
    `Price ${dir} ${dir === 'was roughly flat' ? '' : `${Math.abs(s.changePct).toFixed(2)}% `}from ${usd(s.open)} to ${usd(s.close)}.`,
    `High ${usd(s.high)}, low ${usd(s.low)}.`,
  ]
  if (live) parts.push(`Latest quote ${usd(live.price)}.`)
  return parts.join(' ').replace(/\s+/g, ' ')
}
