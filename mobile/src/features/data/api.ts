// Typed client for contracts/openapi.yaml v0.5.0 (markets, candles, quote, challenges, signals, setups, evidence,
// experiments, auth, paper). The base URL comes from EXPO_PUBLIC_API_URL. A release build needs an https origin there;
// only a development build may default to the founder's local Worker (reached on devices through
// `adb reverse tcp:8787 tcp:8787`). With no acceptable origin the client makes no request at all (review A08). No
// provider credentials are ever held in the app; the only secret the app holds is the user's own short-lived session
// token (see features/auth/session-store.ts), sent only to the configured origin.

import { isOnOrigin, resolveApiOrigin } from './api-origin'

const IS_DEV = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production'

/** The trusted API origin, or null when the build has none (the app then shows "server not configured"). */
export const API_ORIGIN: string | null = resolveApiOrigin(
  process.env.EXPO_PUBLIC_API_URL,
  IS_DEV,
  process.env.EXPO_PUBLIC_DEVICE_LOOPBACK === 'true',
  // Release builds: the origin must equal this pin exactly or the client makes no request (review A08). A0 sets it to
  // the deployed Worker's origin; `npm run check:release-env` checks the build environment.
  process.env.EXPO_PUBLIC_API_ORIGIN_PIN,
)
/** Display text for the configured server. */
export const API_URL: string = API_ORIGIN ?? ''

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
// T-PD-27: LIQUIDATED, a leveraged paper position closed at its liquidation price.
export type ExitReason = 'TP' | 'SL' | 'TIMEOUT' | 'MANUAL' | 'GAP' | 'LIQUIDATED'
export type CancelReason =
  | 'ENTRY_BAR_MISSING'
  | 'ENTRY_BAR_INVALID'
  | 'USER_CANCELLED'
  | 'BARRIERS_AT_FILL'
  | 'SIZE_TOO_SMALL'
  /** T-PD-30: the loss at the stop from the real fill was over the plan's limit sent with the order. */
  | 'PLAN_LOSS_EXCEEDED'

export interface OrderRequest {
  market_id: string
  setup_id?: string | null
  direction: 'LONG' | 'SHORT'
  /** The margin taken from paper capital (T-PD-27 §A.2); the position is this × leverage. */
  notional_micro_usd: number
  /** T-PD-27 with the founder's change: a whole number 1 to 125 (default 1 on the server). */
  leverage?: number
  /** T-PD-27: sent with `direction`, always the same way round. */
  side?: 'long' | 'short'
  /**
   * T-PD-30 (QAS finding 2): the plan's loss limit per trade, micro-USD, when the plan check ran. The server cancels the
   * order before it opens (`PLAN_LOSS_EXCEEDED`) if the loss at the stop from the real fill is over it.
   */
  max_loss_micro_usd?: number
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
  /** T-PD-27 §A.8; absent from servers before it (then: long or short by `direction`, 1×). */
  side?: 'long' | 'short'
  leverage?: number
  notional_usd?: number
  liquidation_price?: number | null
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
  /** T-PD-30 (QAS finding 5): the current journey's figures over every order, in the same snapshot. */
  journey_stats?: JourneyStats | null
}

export interface JourneyStats {
  realized_pnl_micro_usd: number
  wins_micro_usd: number
  losses_micro_usd: number
  wins: number
  losses: number
  largest_loss_micro_usd: number | null
  fees_micro_usd: number
}

// ---- errors ------------------------------------------------------------------------------------------------------

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    /** Seconds to wait, from the Retry-After header of a 429 or 503. */
    public readonly retryAfterSeconds: number | null = null,
    /**
     * T-PD-22: the other fields of the error body (never its `message`), for answers that carry data, such as
     * 409 RESTART_FEE_UNMATCHED with the held receipt and `current_journey`. Read only through checked parsers.
     */
    public readonly details: Readonly<Record<string, unknown>> | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// There is deliberately no "current session" lookup in this module (review A02): every authenticated call is handed the
// token it must use, captured by the caller when its operation began, so work that started under one wallet's session
// can never go out under another's.
let unauthorizedHandler: (token: string) => void = () => undefined

/**
 * Called when a request that sent a session token comes back 401, with THAT token, so the app drops only the session
 * that was actually refused (a late 401 for an old token must not end a newer session).
 */
export function setUnauthorizedHandler(fn: (token: string) => void) {
  unauthorizedHandler = fn
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: unknown
  /** Send `token` as a bearer header. With no token the call is refused (401) before the network is touched. */
  auth?: boolean
  /** The session token to send, as captured by the caller. */
  token?: string
  /**
   * Asked immediately before the request is sent; false means the session this call belongs to is no longer the one in
   * force, and nothing is sent (STALE_SESSION).
   */
  guard?: () => boolean
  /** `body` is already serialized JSON and is sent as is. */
  rawBody?: boolean
  headers?: Record<string, string>
  timeoutMs?: number
  /** Given the HTTP Date header of a successful answer (null when absent): the server's time (T-PD-10 F9). */
  onDate?: (header: string | null) => void
}

export function parseRetryAfter(value: string | null | undefined): number | null {
  if (!value) return null
  const n = Number(value)
  if (Number.isFinite(n) && n >= 0) return Math.min(Math.ceil(n), 3600)
  const at = Date.parse(value)
  if (Number.isFinite(at)) return Math.min(Math.max(0, Math.ceil((at - Date.now()) / 1000)), 3600)
  return null
}

/** Error codes the app recognises are short upper-case identifiers; anything else from the server is not kept. */
const CODE_SHAPE = /^[A-Z][A-Z0-9_]{0,63}$/

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (API_ORIGIN === null) {
    throw new ApiError(0, 'CONFIG', 'The app has no trusted server address configured.')
  }
  const token = opts.auth ? (opts.token ?? null) : null
  if (opts.auth && !token) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in with your wallet first.')
  const url = `${API_ORIGIN}${path}`
  // The bearer only ever goes to the configured origin (paths here are fixed app strings that start with "/v1/").
  if (!path.startsWith('/') || !isOnOrigin(url, API_ORIGIN)) {
    throw new ApiError(0, 'CONFIG', 'The request address was not on the trusted server.')
  }
  // The last moment before the bytes go out: if the wallet or session changed since the operation began, send nothing.
  if (opts.guard && !opts.guard()) {
    throw new ApiError(0, 'STALE_SESSION', 'The wallet or sign-in changed before this was sent, so nothing was sent.')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 12_000)
  const hasBody = opts.body !== undefined
  let res: Response
  try {
    res = await fetch(url, {
      body: hasBody ? (opts.rawBody ? (opts.body as string) : JSON.stringify(opts.body)) : undefined,
      headers: {
        accept: 'application/json',
        ...(hasBody ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...opts.headers,
      },
      method: opts.method ?? 'GET',
      // Authenticated calls must not be redirected anywhere (the bearer would travel with them on some stacks).
      ...(token ? { redirect: 'error' as const } : {}),
      signal: controller.signal,
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach the tradefolio.fi server.')
  } finally {
    clearTimeout(timer)
  }
  if (token && typeof res.url === 'string' && res.url !== '' && !isOnOrigin(res.url, API_ORIGIN)) {
    throw new ApiError(0, 'NETWORK', 'The answer did not come from the tradefolio.fi server.')
  }
  if (!res.ok) {
    // The server's own `message` is never kept: UI text comes from features/data/error-text.ts only (review A09).
    let code = `HTTP_${res.status}`
    let details: Record<string, unknown> | null = null
    try {
      const body = (await res.json()) as { code?: unknown }
      if (typeof body.code === 'string' && CODE_SHAPE.test(body.code)) code = body.code
      if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
        const { message: _message, ...rest } = body as Record<string, unknown>
        details = rest
      }
    } catch {
      // keep the default
    }
    if (res.status === 401 && token) unauthorizedHandler(token)
    throw new ApiError(
      res.status,
      code,
      `The server answered ${res.status} (${code}).`,
      parseRetryAfter(res.headers?.get?.('retry-after')),
      details,
    )
  }
  opts.onDate?.(res.headers?.get?.('date') ?? null)
  if (res.status === 204) return undefined as T
  try {
    return (await res.json()) as T
  } catch {
    // A 2xx whose body cannot be read: the server may well have acted. Callers that write treat this as "unknown".
    throw new ApiError(res.status, 'BAD_RESPONSE', 'The server answered, but the answer could not be read.')
  }
}

/** The Idempotency-Key shape in the contract (header and by-key path): 8 to 64 of letters, digits, "_" and "-". */
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/

const ORDER_STATUSES = new Set(['PENDING', 'OPEN', 'CLOSED', 'CANCELLED'])

/** Minimal shape check for an order answer; the display code reads the rest defensively. */
export function isOrder(x: unknown): x is Order {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return typeof o.id === 'string' && o.id !== '' && typeof o.status === 'string' && ORDER_STATUSES.has(o.status)
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const optional = (v: unknown, ok: (x: unknown) => boolean): boolean => v === undefined || v === null || ok(v)

/**
 * Strict check against the contract's `Order` schema (contracts/openapi.yaml): every required field with its type, and any
 * optional field that is present with its type. A lookup's 200 ends the saved record, so it must be a real Order, not
 * anything that happens to carry an id and a status (T-A5-11).
 */
export function isContractOrder(x: unknown): x is Order {
  if (!isOrder(x)) return false
  const o = x as unknown as Record<string, unknown>
  return (
    typeof o.market_id === 'string' &&
    o.market_id !== '' &&
    (o.direction === 'LONG' || o.direction === 'SHORT') &&
    isInt(o.notional_micro_usd) &&
    isInt(o.sl_price) &&
    isInt(o.tp_price) &&
    isInt(o.horizon_bars) &&
    isInt(o.created_ts) &&
    isInt(o.fees_micro_usd) &&
    optional(o.setup_id, (v) => typeof v === 'string') &&
    optional(o.qty_nano, isInt) &&
    optional(o.entry_ts, isInt) &&
    optional(o.entry_price, isInt) &&
    optional(o.exit_ts, isInt) &&
    optional(o.exit_price, isInt) &&
    optional(o.pnl_micro_usd, isInt) &&
    optional(o.exit_reason, (v) => ['TP', 'SL', 'TIMEOUT', 'MANUAL', 'GAP', 'LIQUIDATED'].includes(v as string)) &&
    optional(o.cancel_reason, (v) =>
      [
        'ENTRY_BAR_MISSING',
        'ENTRY_BAR_INVALID',
        'USER_CANCELLED',
        'BARRIERS_AT_FILL',
        'SIZE_TOO_SMALL',
        'PLAN_LOSS_EXCEEDED',
      ].includes(
        v as string,
      ),
    ) &&
    (o.close_requested === undefined || typeof o.close_requested === 'boolean')
  )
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
  closePosition: (token: string, orderId: string, guard?: () => boolean) =>
    request<Order>(`/v1/paper/positions/${encodeURIComponent(orderId)}/close`, {
      auth: true,
      guard,
      method: 'POST',
      token,
    }),
  /**
   * `bodyJson` is the serialized OrderRequest and is sent exactly as given. This is the FIRST attempt only: when its
   * answer is lost the app never POSTs again, it looks the key up (`lookupOrder`). A 2xx that is not an order is
   * reported as BAD_RESPONSE, an unknown outcome: the order may exist on the server.
   */
  createOrder: async (token: string, bodyJson: string, idempotencyKey: string, guard?: () => boolean) => {
    const created = await request<Order>('/v1/paper/orders', {
      auth: true,
      body: bodyJson,
      guard,
      headers: { 'idempotency-key': idempotencyKey },
      method: 'POST',
      rawBody: true,
      token,
    })
    if (!isOrder(created))
      throw new ApiError(200, 'BAD_RESPONSE', 'The server answered, but the answer was not an order.')
    return created
  },
  /**
   * Read-only lookup of the order the server accepted for an Idempotency-Key (contract 0.5.3,
   * GET /v1/paper/orders/by-key/{key}): 200 the order; 404 ORDER_NOT_FOUND means no retained receipt at lookup time, NOT
   * proof that nothing was placed (the original POST may still be committing, or the receipt may have been pruned).
   * Never creates or changes anything, so it is the only thing "Check order" calls. A 200 that is not a full contract
   * Order is reported as BAD_RESPONSE (outcome still unknown, record kept).
   */
  lookupOrder: async (token: string, idempotencyKey: string, guard?: () => boolean) => {
    // The key was generated by the app, but the path is built from it: refuse anything the contract would refuse.
    if (!IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'The saved order key is not valid.')
    }
    const found = await request<Order>(`/v1/paper/orders/by-key/${idempotencyKey}`, { auth: true, guard, token })
    if (!isContractOrder(found))
      throw new ApiError(200, 'BAD_RESPONSE', 'The server answered, but the answer was not an order.')
    return found
  },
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
  portfolio: (token: string, guard?: () => boolean) =>
    request<Portfolio>('/v1/paper/portfolio', { auth: true, guard, token }),
  quote: (id: string) => request<Quote>(`/v1/markets/${encodeURIComponent(id)}/quote`),
  reveal: (id: string, choice: Choice, attemptId: string) =>
    request<ChallengeReveal>(`/v1/challenges/${encodeURIComponent(id)}/reveal`, {
      body: { attempt_id: attemptId, choice },
      method: 'POST',
    }),
  resetPaper: (token: string, guard?: () => boolean) =>
    request<Portfolio>('/v1/paper/reset', { auth: true, guard, method: 'POST', token }),
  /** Revokes exactly `token` (often a session already dropped locally). */
  revokeSession: (token: string) => request<void>('/v1/auth/session', { auth: true, method: 'DELETE', token }),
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
