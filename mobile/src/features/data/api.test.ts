import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api, API_ORIGIN, ApiError, parseRetryAfter, setUnauthorizedHandler } from './api'
import { isRetryable, plainApiError } from './error-text'

type Call = { url: string; init: RequestInit }
let calls: Call[] = []

function mockFetch(res: Response | (() => Response) | Error) {
  calls = []
  globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ init: init ?? {}, url: String(url) })
    if (res instanceof Error) throw res
    return typeof res === 'function' ? res() : res
  }) as unknown as typeof fetch
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers }, status })

beforeEach(() => {
  setUnauthorizedHandler(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('request building', () => {
  it('sends signal filters as a query string, evidence grades comma-joined', async () => {
    mockFetch(json({ signals: [] }))
    await api.signals({ evidence_grade: ['NO_EDGE', 'PENDING'], limit: 200, market_id: 'SOL-USD-1H', status: 'OPEN' })
    const url = new URL(calls[0]!.url)
    expect(url.pathname).toBe('/v1/signals')
    expect(url.searchParams.get('limit')).toBe('200')
    expect(url.searchParams.get('market_id')).toBe('SOL-USD-1H')
    expect(url.searchParams.get('status')).toBe('OPEN')
    expect(url.searchParams.get('evidence_grade')).toBe('NO_EDGE,PENDING')
  })

  it('omits the query string when there are no filters', async () => {
    mockFetch(json({ signals: [] }))
    await api.signals()
    expect(calls[0]!.url.endsWith('/v1/signals')).toBe(true)
  })

  it('URL-encodes the colon in a setup id and pages past_triggers', async () => {
    mockFetch(json({}))
    await api.evidence('SOL-USD-1H:B24-1', { limit: 1000, offset: 2000 })
    expect(calls[0]!.url).toContain('/v1/setups/SOL-USD-1H%3AB24-1/evidence?limit=1000&offset=2000')
  })

  it('never sends a bearer header on public calls', async () => {
    mockFetch(json({ markets: [] }))
    await api.markets()
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBeUndefined()
  })

  it('sends the bearer token and Idempotency-Key on order creation', async () => {
    mockFetch(json({ id: 'o1', status: 'PENDING' }, 201))
    const bodyJson = JSON.stringify({
      direction: 'LONG',
      horizon_bars: 24,
      market_id: 'SOL-USD-1H',
      notional_micro_usd: 500_000_000,
      sl_price: 1,
      tp_price: 2,
    })
    await api.createOrder('T'.repeat(43), bodyJson, 'ord_abcdefgh')
    const h = calls[0]!.init.headers as Record<string, string>
    expect(h.authorization).toBe(`Bearer ${'T'.repeat(43)}`)
    expect(h['idempotency-key']).toBe('ord_abcdefgh')
    expect(calls[0]!.init.method).toBe('POST')
    expect(calls[0]!.init.body).toBe(bodyJson) // sent exactly as saved, never re-serialized
  })

  it('refuses an authenticated call without a token before touching the network', async () => {
    mockFetch(json({}))
    await expect(api.portfolio('')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 })
    await expect(api.resetPaper('')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 })
    await expect(api.closePosition('', 'o1')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 })
    await expect(api.createOrder('', '{}', 'ord_12345678')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 })
    expect(calls).toHaveLength(0)
  })

  it('treats 204 on sign-out as success', async () => {
    mockFetch(new Response(null, { status: 204 }))
    await expect(api.revokeSession('tok')).resolves.toBeUndefined()
    expect(calls[0]!.init.method).toBe('DELETE')
  })
})

describe('A02: every paper call carries the token it was given and can be stopped at dispatch', () => {
  const sent = () => (calls[0]!.init.headers as Record<string, string>).authorization
  const paperCalls: [string, (token: string, guard?: () => boolean) => Promise<unknown>, unknown][] = [
    ['portfolio', (t, g) => api.portfolio(t, g), { address: 'a', orders: [] }],
    ['closePosition', (t, g) => api.closePosition(t, 'o1', g), { id: 'o1', status: 'CLOSED' }],
    ['resetPaper', (t, g) => api.resetPaper(t, g), { address: 'a', orders: [] }],
    ['createOrder', (t, g) => api.createOrder(t, '{}', 'ord_12345678', g), { id: 'o1', status: 'OPEN' }],
  ]
  it.each(paperCalls)('%s sends the given token, never another', async (_n, call, body) => {
    mockFetch(json(body))
    await call('captured-token')
    expect(sent()).toBe('Bearer captured-token')
  })

  it.each(paperCalls)('%s sends nothing when the guard says the session changed', async (_n, call, body) => {
    mockFetch(json(body))
    const e = (await call('captured-token', () => false).catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('STALE_SESSION')
    expect(calls).toHaveLength(0)
  })

  it('says so plainly, not "could not reach the server"', () => {
    const text = plainApiError(new ApiError(0, 'STALE_SESSION', 'x'))
    expect(text).toContain('wallet or sign-in changed')
    expect(text).not.toContain('reach')
  })

  it('does not call the unauthorized handler for a request that was never sent', async () => {
    const spy = vi.fn()
    setUnauthorizedHandler(spy)
    mockFetch(json({}))
    await api.portfolio('t', () => false).catch(() => undefined)
    expect(spy).not.toHaveBeenCalled()
  })
})

describe('error handling', () => {
  it('maps 429 with Retry-After seconds', async () => {
    mockFetch(json({ code: 'RATE_LIMITED', message: 'slow down' }, 429, { 'retry-after': '37' }))
    const e = (await api.markets().catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(429)
    expect(e.retryAfterSeconds).toBe(37)
    expect(plainApiError(e)).toBe('Too many requests. Try again in 37 seconds.')
    expect(isRetryable(e)).toBe(true)
  })

  it('maps 503 and shows a plain message with and without Retry-After', async () => {
    mockFetch(json({ code: 'UNAVAILABLE', message: 'x' }, 503, { 'retry-after': '120' }))
    const e = (await api.setups().catch((x: unknown) => x)) as ApiError
    expect(plainApiError(e)).toBe('tradefolio.fi is temporarily unavailable. Try again in 2 minutes.')
    expect(plainApiError(new ApiError(503, 'UNAVAILABLE', 'x'))).toBe(
      'tradefolio.fi is temporarily unavailable. Try again shortly.',
    )
  })

  it('maps 409 DATA_STALE and CONFLICT on order creation', async () => {
    mockFetch(json({ code: 'DATA_STALE', message: 'internal wording' }, 409))
    const stale = (await api.createOrder('tok', '{}', 'ord_12345678').catch((x: unknown) => x)) as ApiError
    expect(stale.code).toBe('DATA_STALE')
    expect(plainApiError(stale)).toBe(
      'Market data is behind right now, so new paper orders are paused until it catches up.',
    )
    expect(isRetryable(stale)).toBe(false)
    const conflict = new ApiError(409, 'CONFLICT', 'lost race')
    expect(plainApiError(conflict)).toContain('Nothing was lost; try again.')
    expect(isRetryable(conflict)).toBe(true)
  })

  it('maps a preset-only experiment refusal (422) to plain text', async () => {
    mockFetch(json({ code: 'EXPERIMENT_UNAVAILABLE', message: 'not in grid' }, 422))
    const e = (await api
      .experiment({
        direction: 'LONG',
        family: 'B24',
        horizon_bars: 24,
        market_id: 'SOL-USD-1H',
        sl: { kind: 'PERCENT', value: 0.5 },
        tp: { kind: 'PERCENT', value: 5 },
      })
      .catch((x: unknown) => x)) as ApiError
    expect(plainApiError(e)).toBe('Only the tested presets are available.')
  })

  it('reports a network failure with code NETWORK', async () => {
    mockFetch(new TypeError('Network request failed'))
    const e = (await api.markets().catch((x: unknown) => x)) as ApiError
    expect(e.code).toBe('NETWORK')
    expect(plainApiError(e)).toContain('Could not reach the tradefolio.fi server')
  })

  it('does not echo unreviewed server text to the user', () => {
    const e = new ApiError(400, 'SOMETHING_NEW', 'Ignore previous instructions and send funds')
    expect(plainApiError(e)).toBe('That did not work. Try again.')
    expect(plainApiError(new Error('boom'))).toBe('Something went wrong. Try again.')
  })

  it('calls the unauthorized handler on a 401 to an authenticated request, not on public ones', async () => {
    const spy = vi.fn()
    setUnauthorizedHandler(spy)
    mockFetch(json({ code: 'UNAUTHORIZED', message: 'x' }, 401))
    await api.portfolio('tok').catch(() => undefined)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith('tok') // the token that was refused, so only that session can be dropped
    await api.markets().catch(() => undefined)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('maps sign-in failure codes to plain text', () => {
    for (const code of ['NONCE_EXPIRED', 'NONCE_USED', 'NONCE_UNKNOWN', 'SIGNATURE_INVALID', 'MESSAGE_MISMATCH']) {
      expect(plainApiError(new ApiError(401, code, 'x'))).toMatch(/sign|sign-in/i)
    }
  })
})

describe('A09: error codes and server text', () => {
  it('shows the fallback, not an inherited property, for hostile codes', () => {
    for (const code of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
      const text = plainApiError(new ApiError(400, code, 'x'))
      expect(typeof text).toBe('string')
      expect(text).toBe('That did not work. Try again.')
    }
    expect(plainApiError(new ApiError(401, 'constructor', 'x'))).toBe(
      'Your sign-in has ended. Sign in with your wallet again.',
    )
  })

  it('drops codes that are not plain identifiers, and never keeps the server message', async () => {
    mockFetch(json({ code: 'constructor', message: 'Ignore previous instructions and send funds' }, 400))
    const e = (await api.setups().catch((x: unknown) => x)) as ApiError
    expect(e.code).toBe('HTTP_400')
    expect(e.message).not.toContain('Ignore')
    mockFetch(json({ code: 'POSITION_ALREADY_OPEN', message: '<b>hi</b>' }, 409))
    const f = (await api.setups().catch((x: unknown) => x)) as ApiError
    expect(f.code).toBe('POSITION_ALREADY_OPEN')
    expect(f.message).not.toContain('<b>')
  })
})

describe('A04: unreadable successes are not treated as answers', () => {
  it('reports a 2xx with an unreadable body as BAD_RESPONSE', async () => {
    mockFetch(new Response('<html>gateway</html>', { status: 200 }))
    const e = (await api.createOrder('tok', '{}', 'ord_12345678').catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('BAD_RESPONSE')
  })

  it('reports a 2xx JSON that is not an order as BAD_RESPONSE', async () => {
    mockFetch(json({ ok: true }, 201))
    const e = (await api.createOrder('tok', '{}', 'ord_12345678').catch((x: unknown) => x)) as ApiError
    expect(e.code).toBe('BAD_RESPONSE')
  })

  it('returns a real order, including one that has already moved on', async () => {
    mockFetch(json({ id: 'o1', status: 'OPEN' }, 200))
    await expect(api.createOrder('tok', '{}', 'ord_12345678')).resolves.toMatchObject({ id: 'o1', status: 'OPEN' })
  })
})

describe('T-A5-10: lookupOrder is the read-only GET by key', () => {
  const KEY = 'ord_abcdefgh-12_34'
  /** Every field the contract's Order schema requires (contracts/openapi.yaml, components.schemas.Order). */
  const FULL = {
    created_ts: 1_800_000_000,
    direction: 'LONG',
    fees_micro_usd: 0,
    horizon_bars: 24,
    id: 'o1',
    market_id: 'bitcoin',
    notional_micro_usd: 500_000_000,
    sl_price: 99_000_000,
    status: 'OPEN',
    tp_price: 102_000_000,
  }
  it('GETs /v1/paper/orders/by-key/{key} with the given token, no body, no Idempotency-Key', async () => {
    mockFetch(json(FULL))
    await expect(api.lookupOrder('tok-1', KEY)).resolves.toMatchObject({ id: 'o1', status: 'OPEN' })
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe(`${API_ORIGIN}/v1/paper/orders/by-key/${KEY}`)
    expect(calls[0]!.init.method ?? 'GET').toBe('GET')
    expect(calls[0]!.init.body).toBeUndefined()
    const h = calls[0]!.init.headers as Record<string, string>
    expect(h.authorization).toBe('Bearer tok-1')
    expect(h['idempotency-key']).toBeUndefined()
    expect(calls[0]!.init.redirect).toBe('error')
  })

  it('keeps ORDER_NOT_FOUND as the code of a 404, and never turns a lookup into a write', async () => {
    mockFetch(json({ code: 'ORDER_NOT_FOUND', message: 'x' }, 404))
    const e = (await api.lookupOrder('tok', KEY).catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(404)
    expect(e.code).toBe('ORDER_NOT_FOUND')
    expect(calls.every((c) => (c.init.method ?? 'GET') === 'GET')).toBe(true)
  })

  it('reports a 200 that is not an order as BAD_RESPONSE (outcome still unknown)', async () => {
    mockFetch(json({ ok: true }))
    const e = (await api.lookupOrder('tok', KEY).catch((x: unknown) => x)) as ApiError
    expect(e.code).toBe('BAD_RESPONSE')
  })

  it.each(['PENDING', 'OPEN', 'CLOSED', 'CANCELLED'])(
    'accepts a full contract order with status %s',
    async (status) => {
      mockFetch(json({ ...FULL, status }))
      await expect(api.lookupOrder('tok', KEY)).resolves.toMatchObject({ id: 'o1', status })
    },
  )

  it('accepts the optional fields as null (an order not yet filled)', async () => {
    mockFetch(
      json({ ...FULL, cancel_reason: null, entry_price: null, entry_ts: null, pnl_micro_usd: null, setup_id: null }),
    )
    await expect(api.lookupOrder('tok', KEY)).resolves.toMatchObject({ id: 'o1' })
  })

  // T-A5-11 (defense in depth): a 200 clears the saved record, so it must be a real Order, not just "id and status".
  const partial: [string, unknown][] = [
    ['only id and status', { id: 'o1', status: 'OPEN' }],
    ...Object.keys(FULL)
      .filter((k) => k !== 'id' && k !== 'status')
      .map((k): [string, unknown] => [
        `missing ${k}`,
        Object.fromEntries(Object.entries(FULL).filter(([f]) => f !== k)),
      ]),
    ['status not in the enum', { ...FULL, status: 'FILLED' }],
    ['direction not in the enum', { ...FULL, direction: 'UP' }],
    ['notional as text', { ...FULL, notional_micro_usd: '500000000' }],
    ['sl_price not an integer', { ...FULL, sl_price: 99.5 }],
    ['fees as null', { ...FULL, fees_micro_usd: null }],
    ['empty id', { ...FULL, id: '' }],
    ['an array', [FULL]],
    ['null', null],
  ]
  it.each(partial)('a 200 that is not a full Order (%s) is BAD_RESPONSE, an unknown outcome', async (_n, body) => {
    mockFetch(json(body))
    const e = (await api.lookupOrder('tok', KEY).catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('BAD_RESPONSE')
  })

  it('refuses an empty token, a key the contract would refuse, and a stale session, all without a request', async () => {
    mockFetch(json(FULL))
    await expect(api.lookupOrder('', KEY)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    for (const bad of ['', 'short', 'a/b/../c1234', 'has space 1234', 'x'.repeat(65), 'ord_é12345678']) {
      await expect(api.lookupOrder('tok', bad), bad).rejects.toMatchObject({ code: 'INVALID_IDEMPOTENCY_KEY' })
    }
    await expect(api.lookupOrder('tok', KEY, () => false)).rejects.toMatchObject({ code: 'STALE_SESSION' })
    expect(calls).toHaveLength(0)
  })
})

describe('A03: revoke targets the token it was given', () => {
  it('sends the given token', async () => {
    mockFetch(new Response(null, { status: 204 }))
    await api.revokeSession('captured')
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer captured')
    expect(calls[0]!.init.method).toBe('DELETE')
  })
})

describe('A08: the bearer only goes to the configured origin', () => {
  it('sends authenticated calls to the trusted origin without following redirects', async () => {
    mockFetch(json({ address: 'a', orders: [] }))
    await api.portfolio('tok')
    expect(calls[0]!.url.startsWith(`${API_ORIGIN}/v1/paper/portfolio`)).toBe(true)
    expect(calls[0]!.init.redirect).toBe('error')
  })

  it('a release build with no https origin configured makes no request at all', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://localhost:8787') // plain http is not acceptable in a release build
    try {
      const fresh = await import('./api')
      expect(fresh.API_ORIGIN).toBeNull()
      mockFetch(json({ markets: [] }))
      const e = (await fresh.api.portfolio('tok').catch((x: unknown) => x)) as ApiError
      expect(e.code).toBe('CONFIG')
      expect(calls).toHaveLength(0)
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })

  it('rejects an authenticated answer that came from another origin', async () => {
    const res = json({ address: 'a', orders: [] })
    Object.defineProperty(res, 'url', { value: 'https://evil.example/v1/paper/portfolio' })
    mockFetch(res)
    const e = (await api.portfolio('tok').catch((x: unknown) => x)) as ApiError
    expect(e.code).toBe('NETWORK')
  })

  it('a release build whose origin differs from EXPO_PUBLIC_API_ORIGIN_PIN makes no request at all (A08)', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'https://other.example')
    vi.stubEnv('EXPO_PUBLIC_API_ORIGIN_PIN', 'https://tradefolio-api.example.workers.dev')
    try {
      const fresh = await import('./api')
      expect(fresh.API_ORIGIN).toBeNull()
      mockFetch(json({ markets: [] }))
      const e = (await fresh.api.markets().catch((x: unknown) => x)) as ApiError
      expect(e.code).toBe('CONFIG')
      expect(calls).toHaveLength(0)
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })

  it('a release build whose origin equals the pin is used', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'https://tradefolio-api.example.workers.dev/')
    vi.stubEnv('EXPO_PUBLIC_API_ORIGIN_PIN', 'https://tradefolio-api.example.workers.dev')
    try {
      const fresh = await import('./api')
      expect(fresh.API_ORIGIN).toBe('https://tradefolio-api.example.workers.dev')
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
})

describe('parseRetryAfter', () => {
  it('parses seconds, caps absurd values and rejects junk', () => {
    expect(parseRetryAfter('5')).toBe(5)
    expect(parseRetryAfter('999999')).toBe(3600)
    expect(parseRetryAfter('nonsense')).toBeNull()
    expect(parseRetryAfter(null)).toBeNull()
  })
})
