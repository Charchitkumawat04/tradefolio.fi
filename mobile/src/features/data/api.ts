// Typed client for contracts/openapi.yaml v0.2 (markets, candles, quote, challenges).
// The base URL comes from EXPO_PUBLIC_API_URL; the default is the founder's local Worker, reached on
// devices through `adb reverse tcp:8787 tcp:8787`. No credentials are ever held in the app.

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787').replace(/\/$/, '')

export interface Source {
  provider: 'coingecko'
  dataset?: string
  attribution: string
  attribution_url: string
}

export interface Freshness {
  last_bar_close_ts: number
  age_seconds: number
  stale: boolean
}

export interface Market {
  id: string
  base: string
  quote: string
  interval_seconds: number
  price_kind: 'aggregated_index' | 'dex_pool'
  venue: string | null
  coverage: { first_ts: number; last_ts: number; bars: number; missing_bars: number }
  freshness: Freshness
  source: Source
}

export interface Candle {
  open_ts: number
  close_ts: number
  o: number
  h: number
  l: number
  c: number
  v?: number | null
}

export interface CandleSeries {
  market_id: string
  data_cutoff_ts: number
  candles: Candle[]
  source: Source
}

export interface Quote {
  market_id: string
  price: number
  change_24h_bp: number | null
  source_updated_ts: number
  fetched_ts: number
  stale: boolean
  source: Source
}

export interface Challenge {
  id: string
  market_id: string
  cutoff_ts: number
  horizon_bars: number
  question: string
  candles: Candle[]
  context?: { label: string; value: string }[]
  source: Source
}

export type Choice = 'UP' | 'DOWN' | 'SKIP'

export interface ChallengeReveal {
  challenge_id: string
  choice: Choice
  actual: 'UP' | 'DOWN' | 'FLAT'
  change_pct: number
  result: 'CORRECT' | 'INCORRECT' | 'SKIPPED' | 'FLAT_NO_SCORE'
  cutoff_ts: number
  future_candles: Candle[]
  explanation: string[]
  source: Source
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { accept: 'application/json', ...(init?.body ? { 'content-type': 'application/json' } : {}) },
      signal: controller.signal,
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach the tradefolio.fi server.')
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    let code = `HTTP_${res.status}`
    let message = `The server answered ${res.status}.`
    try {
      const body = (await res.json()) as { code?: string; message?: string }
      code = body.code ?? code
      message = body.message ?? message
    } catch {
      // keep defaults
    }
    throw new ApiError(res.status, code, message)
  }
  return (await res.json()) as T
}

export const api = {
  candles: (id: string, limit: number) =>
    request<CandleSeries>(`/v1/markets/${encodeURIComponent(id)}/candles?limit=${limit}`),
  markets: () => request<{ markets: Market[] }>('/v1/markets'),
  nextChallenge: (exclude: string[]) =>
    request<Challenge>(
      `/v1/challenges/next${exclude.length ? `?exclude=${encodeURIComponent(exclude.slice(-50).join(','))}` : ''}`,
    ),
  quote: (id: string) => request<Quote>(`/v1/markets/${encodeURIComponent(id)}/quote`),
  reveal: (id: string, choice: Choice, attemptId: string) =>
    request<ChallengeReveal>(`/v1/challenges/${encodeURIComponent(id)}/reveal`, {
      body: JSON.stringify({ attempt_id: attemptId, choice }),
      method: 'POST',
    }),
}

export const MARKET_IDS = { BTC: 'BTC-USD-1H', ETH: 'ETH-USD-1H', SOL: 'SOL-USD-1H' } as const
