// Deep-link handling, kept pure and strict. A link is data from outside the app (AGENTS.md rule 8). Expo Router
// subscribes to native URLs itself, so the allowlist is enforced where it dispatches them: `redirectSystemPath` in
// src/app/+native-intent.ts calls `routeForSystemPath` below, BEFORE any default routing (review A10). Only the swap
// screen can be opened from outside, only with parameters that pass the patterns here, rebuilt from scratch. Every other
// path goes to Discover. The swap screen validates its parameters again (`validSignalId`).

export interface SwapLink {
  market?: string
  signal?: string
}

const MARKET = /^[A-Z0-9]{2,10}-[A-Z0-9]{2,10}(?:-[A-Z0-9]{2,10}){0,2}-[0-9]{1,2}[HDM]$/
const SIGNAL = /^[A-Za-z0-9_:.-]{1,96}$/

export const SAFE_FALLBACK_ROUTE = '/discover'

export function validMarket(v: unknown): string | undefined {
  return typeof v === 'string' && MARKET.test(v) ? v : undefined
}

export function validSignalId(v: unknown): string | undefined {
  return typeof v === 'string' && SIGNAL.test(v) ? v : undefined
}

/**
 * The swap link as `tradefolio://discover/swap?market=SOL-USD-1H&signal=<id>` or its path form
 * `/discover/swap?...` → its validated params, or null for any other URL. A parameter given more than once, or with a
 * value that does not match, is dropped.
 */
export function parseSwapLink(url: string | null | undefined): SwapLink | null {
  if (!url) return null
  const m = /^(?:tradefolio:\/\/\/?|\/)discover\/swap\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(url.trim())
  if (!m) return null
  const seen = new Map<string, number>()
  const values = new Map<string, string>()
  for (const part of (m[1] ?? '').split('&')) {
    if (!part) continue
    const eq = part.indexOf('=')
    const key = eq < 0 ? part : part.slice(0, eq)
    if (key !== 'market' && key !== 'signal') continue
    seen.set(key, (seen.get(key) ?? 0) + 1)
    try {
      values.set(key, decodeURIComponent((eq < 0 ? '' : part.slice(eq + 1)).replace(/\+/g, ' ')))
    } catch {
      values.set(key, '') // fails validation below
    }
  }
  const out: SwapLink = {}
  const market = seen.get('market') === 1 ? validMarket(values.get('market')) : undefined
  const signal = seen.get('signal') === 1 ? validSignalId(values.get('signal')) : undefined
  if (market) out.market = market
  if (signal) out.signal = signal
  return out
}

/** The in-app route for a validated swap link, rebuilt from the allowlisted values only. */
export function swapHref(link: SwapLink): string {
  const q: string[] = []
  if (link.market) q.push(`market=${encodeURIComponent(link.market)}`)
  if (link.signal) q.push(`signal=${encodeURIComponent(link.signal)}`)
  return `/discover/swap${q.length ? `?${q.join('&')}` : ''}`
}

/**
 * Where an incoming system URL or path may go. `/` (a normal launch) is left alone. The swap link becomes its rebuilt
 * route. In a development build the dev-client launcher link passes through. Everything else lands on Discover.
 */
export function routeForSystemPath(path: string | null | undefined, dev = false): string {
  const p = (path ?? '').trim()
  if (p === '' || p === '/' || p === 'tradefolio://' || p === 'tradefolio:///') return '/'
  const swap = parseSwapLink(p)
  if (swap) return swapHref(swap)
  if (dev && /^(?:tradefolio:\/\/\/?|\/)expo-development-client(?:[/?#]|$)/i.test(p)) return p
  return SAFE_FALLBACK_ROUTE
}
