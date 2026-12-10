// Deep-link parsing, kept pure and strict. A link is data from outside the app (AGENTS.md rule 8): only a fixed,
// validated set of parameters is ever passed on to a screen.

export interface SwapLink {
  market?: string
  signal?: string
}

const MARKET = /^[A-Z0-9]{2,10}-[A-Z0-9]{2,10}(?:-[A-Z0-9]{2,10}){0,2}-[0-9]{1,2}[HDM]$/
const SIGNAL = /^[A-Za-z0-9_:.-]{1,96}$/

/** `tradefolio://discover/swap?market=SOL-USD-1H&signal=<id>` → its validated params, or null for any other URL. */
export function parseSwapLink(url: string | null | undefined): SwapLink | null {
  if (!url) return null
  const m = /^tradefolio:\/\/\/?discover\/swap\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(url.trim())
  if (!m) return null
  const out: SwapLink = {}
  for (const part of (m[1] ?? '').split('&')) {
    if (!part) continue
    const eq = part.indexOf('=')
    const key = eq < 0 ? part : part.slice(0, eq)
    let value = ''
    try {
      value = decodeURIComponent((eq < 0 ? '' : part.slice(eq + 1)).replace(/\+/g, ' '))
    } catch {
      continue
    }
    if (key === 'market' && MARKET.test(value)) out.market = value
    if (key === 'signal' && SIGNAL.test(value)) out.signal = value
  }
  return out
}
