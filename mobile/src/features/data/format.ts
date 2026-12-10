// Formatting helpers. Prices arrive as integer micro-USD (contract v0.2 conventions).

function group(intPart: string) {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function usd(micro: number, opts: { decimals?: number } = {}) {
  const v = micro / 1_000_000
  const decimals = opts.decimals ?? (Math.abs(v) >= 1000 ? 0 : 2)
  const [i, f] = Math.abs(v).toFixed(decimals).split('.')
  return `${v < 0 ? '−' : ''}$${group(i)}${f ? `.${f}` : ''}`
}

export function pct(value: number, decimals = 2) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toFixed(decimals)}%`
}

export function bpToPct(bp: number) {
  return pct(bp / 100)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`
}

export function utcTime(ts: number) {
  const d = new Date(ts * 1000)
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`
}

export function utcDate(ts: number) {
  const d = new Date(ts * 1000)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export function utcShort(ts: number) {
  const d = new Date(ts * 1000)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCHours())}:00`
}

export function utcDay(ts: number) {
  const d = new Date(ts * 1000)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

export function ago(seconds: number) {
  if (seconds < 0) return 'just now'
  if (seconds < 60) return `${seconds} s ago`
  const m = Math.floor(seconds / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h} h ago`
  return `${Math.floor(h / 24)} days ago`
}

export function assetName(base: string) {
  return base === 'SOL' ? 'Solana' : base === 'BTC' ? 'Bitcoin' : base === 'ETH' ? 'Ethereum' : base
}
