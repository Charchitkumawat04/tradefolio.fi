// Typed client for contracts/openapi.yaml v0.5.0 (markets, candles, quote, challenges, signals, setups, evidence,
// experiments, auth, paper). The base URL comes from EXPO_PUBLIC_API_URL; the default is the founder's local Worker,
// reached on devices through `adb reverse tcp:8787 tcp:8787`. No provider credentials are ever held in the app; the
// only secret the app holds is the user's own short-lived session token (see features/auth/session-store.ts).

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

// ---- signals, setups, evidence (contract v0.5.0) ----------------------------------------------------------------

export type EvidenceGrade = 'EVIDENCE_QUALIFIED' | 'NO_EDGE' | 'INSUFFICIENT_EVIDENCE' | 'PENDING'
export type RuleFamily = 'B24' | 'B72' | 'R72' | 'R168'
export type SignalStatus = 'PUBLISHED' | 'OPEN' | 'RESOLVED'
export type SignalResolution = 'TP' | 'SL' | 'TIMEOUT' | 'GAP' | 'NO_FILL'

export interface OutcomeMix {
  n: number
  n_effective?: number | null
  tp_first: number
  sl_first: number
  timeout: number
}

export interface IndicatorValue {
  value: number
  pct_rank: number
}

export interface ForwardBand {
  n: number
  period_from_ts: number
  period_to_ts: number
  offsets_h: number[]
  p10: number[]
  p50: number[]
  p90: number[]
}

export type PastTriggerOutcome = 'TP' | 'SL' | 'TIMEOUT' | 'GAP' | 'UNRESOLVED' | 'NO_FILL'

export interface PastTrigger {
  trigger_close_ts: number
  outcome: PastTriggerOutcome
}

export interface SignalRecord {
  id: string
  published_ts: number
  observed_ts: number
  strategy_version: string
  config_digest: string
  data_cutoff_ts: number
  market_id: string
  direction: 'LONG' | 'SHORT'
  entry_policy: string
  sl_price: number
  tp_price: number
  horizon_bars: number
  status: SignalStatus
  resolution?: SignalResolution | null
  net_r?: number | null
  record_hash: string
  rule_id?: string
  rule_family?: RuleFamily | string
  rule_name?: string
  setup_id?: string | null
  evidence_grade?: EvidenceGrade
  trigger_close_ts?: number
  reference_entry_ts?: number
  reference_entry_price?: number | null
  sl_pct?: number
  tp_pct?: number
  outcomes?: OutcomeMix | null
  indicators?: {
    rsi_14?: IndicatorValue | null
    atr_14_pct?: IndicatorValue | null
    dist_mean_24h_pct?: IndicatorValue | null
    dist_mean_72h_pct?: IndicatorValue | null
    dist_mean_168h_pct?: IndicatorValue | null
    realized_vol_24h?: IndicatorValue | null
  } | null
  resolved_ts?: number | null
  forward_band?: ForwardBand | null
  disclaimer?: string
  commitment?: { cluster?: string; tx_signature?: string } | null
}

export type SetupFeedState = 'SETUPS' | 'NO_RELIABLE_SETUP' | 'INSUFFICIENT_EVIDENCE' | 'DATA_STALE'

export interface SetupCard {
  id: string
  market_id: string
  family: string
  name: string
  direction: 'LONG' | 'SHORT'
  published_ts: number
  data_cutoff_ts: number
  strategy_version: string
  horizon_bars: number
  evidence_grade: EvidenceGrade
  evidence_basis?: string
  rule_id?: string
  outcome_period?: { from_ts: number; to_ts: number }
  outcomes: OutcomeMix
  sparkline: number[]
}

export interface SetupFeed {
  state: SetupFeedState
  reason?: string | null
  as_of_ts: number
  data_cutoff_ts: number
  strategy_version: string
  setups: SetupCard[]
  freshness: Freshness
  source: Source
}

export interface BarrierParam {
  kind: 'ATR_MULTIPLE' | 'PERCENT'
  value: number
}

export interface Evidence {
  state?: 'PRE_FINAL' | 'LOCKED_FINAL'
  evidence_grade?: EvidenceGrade
  grade_basis?: string
  locked_evidence?: Record<string, unknown> | null
  past_triggers_total?: number
  past_triggers_next_offset?: number | null
  forward_band?: ForwardBand | null
  past_triggers?: PastTrigger[]
  setup_id?: string | null
  label: 'PRESET_EVALUATED' | 'EXPLORATORY'
  market_id: string
  direction: 'LONG' | 'SHORT'
  params: { sl: BarrierParam; tp: BarrierParam; horizon_bars: number }
  test_window: { segment: 'TRAIN' | 'VALIDATION' | 'TEST' | 'ALL_HISTORY'; from_ts: number; to_ts: number }
  outcomes: OutcomeMix
  net_expectancy_r?: { point: number; lo: number; hi: number; ci_level: number; method: string } | null
  median_r?: number | null
  worst_r?: number | null
  profit_factor?: number | null
  max_drawdown_r?: number | null
  costs: { fee_bps_per_side: number; slippage_bps_per_side: number; half_spread_bps?: number }
  same_bar_rule?: string
  baseline?: { name: string; net_expectancy_r: number; difference_r?: number | null } | null
  methodology: string
  limitations?: string[]
  strategy_version: string
  dataset_digest: string
  source: Source
}

export interface ExperimentRequest {
  market_id: string
  family: string
  direction: 'LONG' | 'SHORT'
  sl: BarrierParam
  tp: BarrierParam
  horizon_bars: number
}

// ---- auth and paper trading --------------------------------------------------------------------------------------

export interface AuthChallenge {
  nonce: string
  message: string
  expires_ts: number
}

export interface Session {
  token: string
  address: string
  expires_ts: number
}

export type OrderStatus = 'PENDING' | 'OPEN' | 'CLOSED' | 'CANCELLED'
export type ExitReason = 'TP' | 'SL' | 'TIMEOUT' | 'MANUAL' | 'GAP'
export type CancelReason =
  'ENTRY_BAR_MISSING' | 'ENTRY_BAR_INVALID' | 'USER_CANCELLED' | 'BARRIERS_AT_FILL' | 'SIZE_TOO_SMALL'

export interface OrderRequest {
  market_id: string
  setup_id?: string | null
  direction: 'LONG' | 'SHORT'
  notional_micro_usd: number
  leverage?: 1
  sl_price: number
  tp_price: number
  horizon_bars: number
}

export interface Order {
  id: string
  status: OrderStatus
  market_id: string
  setup_id?: string | null
  direction: 'LONG' | 'SHORT'
  notional_micro_usd: number
  qty_nano?: number | null
  sl_price: number
  tp_price: number
  horizon_bars: number
  created_ts: number
  entry_ts?: number | null
  entry_price?: number | null
  exit_ts?: number | null
  exit_price?: number | null
  exit_reason?: ExitReason | null
  cancel_reason?: CancelReason | null
  fees_micro_usd: number
  pnl_micro_usd?: number | null
  close_requested?: boolean
}

export interface Portfolio {
  address: string
  starting_cash_micro_usd: number
  cash_micro_usd: number
  equity_micro_usd: number
  realized_pnl_micro_usd: number
  fees_paid_micro_usd: number
  orders: Order[]
  as_of_ts: number
}

// ---- errors ------------------------------------------------------------------------------------------------------

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    /** Seconds to wait, from the Retry-After header of a 429 or 503. */
    public readonly retryAfterSeconds: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// Session token supplier. features/auth/session-store.ts registers the real one at start-up; tests register their own.
// Kept as a plain function slot so this module has no native dependency.
let tokenSupplier: () => string | null = () => null
let unauthorizedHandler: () => void = () => undefined

export function setAuthTokenSupplier(fn: () => string | null) {
  tokenSupplier = fn
}

/** Called when a request that sent a session token comes back 401, so the app can drop the dead session. */
export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: unknown
  /** Send the session token as a bearer header. */
  auth?: boolean
  headers?: Record<string, string>
  timeoutMs?: number
}

export function parseRetryAfter(value: string | null | undefined): number | null {
  if (!value) return null
  const n = Number(value)
  if (Number.isFinite(n) && n >= 0) return Math.min(Math.ceil(n), 3600)
  const at = Date.parse(value)
  if (Number.isFinite(at)) return Math.min(Math.max(0, Math.ceil((at - Date.now()) / 1000)), 3600)
  return null
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 12_000)
  const token = opts.auth ? tokenSupplier() : null
  if (opts.auth && !token) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in with your wallet first.')
  const hasBody = opts.body !== undefined
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      body: hasBody ? JSON.stringify(opts.body) : undefined,
      headers: {
        accept: 'application/json',
        ...(hasBody ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...opts.headers,
      },
      method: opts.method ?? 'GET',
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
      const body = (await res.json()) as { code?: unknown; message?: unknown }
      if (typeof body.code === 'string') code = body.code
      if (typeof body.message === 'string') message = body.message
    } catch {
      // keep defaults
    }
    if (res.status === 401 && token) unauthorizedHandler()
    throw new ApiError(res.status, code, message, parseRetryAfter(res.headers?.get?.('retry-after')))
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export interface SignalQuery {
  limit?: number
  market_id?: string
  status?: SignalStatus
  evidence_grade?: EvidenceGrade[]
  since_ts?: number
}

function qs(params: Record<string, string | number | undefined>) {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
  return parts.length ? `?${parts.join('&')}` : ''
}

export const api = {
  authChallenge: (address: string) =>
    request<AuthChallenge>('/v1/auth/challenge', { body: { address }, method: 'POST' }),
  authVerify: (input: { address: string; nonce: string; signed_message: string; signature: string }) =>
    request<Session>('/v1/auth/verify', { body: input, method: 'POST' }),
  candles: (id: string, limit: number) =>
    request<CandleSeries>(`/v1/markets/${encodeURIComponent(id)}/candles?limit=${limit}`),
  closePosition: (orderId: string) =>
    request<Order>(`/v1/paper/positions/${encodeURIComponent(orderId)}/close`, { auth: true, method: 'POST' }),
  createOrder: (order: OrderRequest, idempotencyKey: string) =>
    request<Order>('/v1/paper/orders', {
      auth: true,
      body: order,
      headers: { 'idempotency-key': idempotencyKey },
      method: 'POST',
    }),
  // The setup id is `<market_id>:<rule_id>`; the colon must be URL-encoded (contract).
  evidence: (setupId: string, page: { limit?: number; offset?: number } = {}) =>
    request<Evidence>(
      `/v1/setups/${encodeURIComponent(setupId)}/evidence${qs({ limit: page.limit, offset: page.offset })}`,
    ),
  experiment: (req: ExperimentRequest) => request<Evidence>('/v1/research/experiments', { body: req, method: 'POST' }),
  markets: () => request<{ markets: Market[] }>('/v1/markets'),
  nextChallenge: (exclude: string[]) =>
    request<Challenge>(
      `/v1/challenges/next${exclude.length ? `?exclude=${encodeURIComponent(exclude.slice(-50).join(','))}` : ''}`,
    ),
  portfolio: () => request<Portfolio>('/v1/paper/portfolio', { auth: true }),
  quote: (id: string) => request<Quote>(`/v1/markets/${encodeURIComponent(id)}/quote`),
  reveal: (id: string, choice: Choice, attemptId: string) =>
    request<ChallengeReveal>(`/v1/challenges/${encodeURIComponent(id)}/reveal`, {
      body: { attempt_id: attemptId, choice },
      method: 'POST',
    }),
  resetPaper: () => request<Portfolio>('/v1/paper/reset', { auth: true, method: 'POST' }),
  revokeSession: () => request<void>('/v1/auth/session', { auth: true, method: 'DELETE' }),
  setups: () => request<SetupFeed>('/v1/setups'),
  signals: (q: SignalQuery = {}) =>
    request<{ signals: SignalRecord[] }>(
      `/v1/signals${qs({
        evidence_grade: q.evidence_grade?.join(','),
        limit: q.limit,
        market_id: q.market_id,
        since_ts: q.since_ts,
        status: q.status,
      })}`,
    ),
}

export const MARKET_IDS = { BTC: 'BTC-USD-1H', ETH: 'ETH-USD-1H', SOL: 'SOL-USD-1H' } as const
