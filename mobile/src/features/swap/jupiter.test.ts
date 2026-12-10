import { describe, expect, it, vi } from 'vitest'

import { fixtures } from './__fixtures__'
import { SwapError } from './errors'
import { createJupiterClient, EXCLUDED_ROUTERS, mapExecuteFailure, parseExecute, parseOrder } from './jupiter'
import { SOL_MINT, USDC_MINT } from './tokens'
import { enableSwapFlagForTests, orderOf, RECORDED_TAKER, WALLET } from './test-utils'

enableSwapFlagForTests()

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, status })
const noSleep = () => Promise.resolve()

function codeOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    return (e as SwapError).code
  }
  return 'NO_ERROR'
}

describe('parseOrder on recorded Jupiter responses', () => {
  it('parses the recorded SOL→USDC order (recorded 2026-12-10T09:52:26Z)', () => {
    const o = orderOf(fixtures.orderSolUsdcMetis, 1234)
    expect(o.router).toBe('metis')
    expect(o.inAmount).toBe(1_000_000n)
    expect(o.outAmount).toBe(59_679n)
    expect(o.otherAmountThreshold).toBe(59_541n)
    expect(o.slippageBps).toBe(23)
    expect(o.feeBps).toBe(2)
    expect(o.routeLabels).toEqual(['Meteora DLMM Pro', 'Raydium CLMM', 'PancakeSwap'])
    expect(o.receivedAtMs).toBe(1234)
    expect(o.transaction.length).toBeGreaterThan(100)
  })

  it('uses the magnitude of priceImpact whichever sign Jupiter returns', () => {
    expect(orderOf(fixtures.orderSolUsdcMetis).priceImpactPct).toBeCloseTo(0.04355638, 6) // recorded as +0.0435…
    expect(orderOf(fixtures.orderUsdcSolMetis).priceImpactPct).toBeCloseTo(0.02369051, 6) // recorded as -0.0236…
  })

  it('maps an order with no transaction and errorCode 1 to "insufficient funds" (recorded)', () => {
    expect(codeOf(() => orderOf(fixtures.orderNoFunds, 0, 'GkwFnmMDvn3HGMpJpWBg8tgJxr3NxNvg3AXxvXVPbRGJ'))).toBe(
      'INSUFFICIENT_FUNDS',
    )
  })

  it('maps errorCode 2 and 3 to insufficient SOL for fees, and other codes to a failed quote', () => {
    const base = { ...fixtures.orderNoFunds }
    expect(codeOf(() => orderOf({ ...base, errorCode: 2 }, 0, base.taker))).toBe('INSUFFICIENT_SOL_FEES')
    expect(codeOf(() => orderOf({ ...base, errorCode: 3 }, 0, base.taker))).toBe('INSUFFICIENT_SOL_FEES')
    expect(codeOf(() => orderOf({ ...base, errorCode: 9 }, 0, base.taker))).toBe('QUOTE_FAILED')
  })

  it('refuses a quote-only reply (no taker, transaction null) (recorded)', () => {
    expect(codeOf(() => orderOf(fixtures.orderQuoteOnly))).toBe('QUOTE_FAILED')
  })

  it('treats unknown shapes as errors', () => {
    const good = fixtures.orderSolUsdcMetis as unknown as Record<string, unknown>
    const bad = (patch: Record<string, unknown>) => codeOf(() => orderOf({ ...good, ...patch }))
    expect(codeOf(() => parseOrder('nope', { inputMint: SOL_MINT, outputMint: USDC_MINT, taker: WALLET }, 0))).toBe(
      'BAD_RESPONSE',
    )
    expect(codeOf(() => parseOrder([], { inputMint: SOL_MINT, outputMint: USDC_MINT, taker: WALLET }, 0))).toBe(
      'BAD_RESPONSE',
    )
    expect(bad({ requestId: undefined })).toBe('BAD_RESPONSE')
    expect(bad({ inAmount: 1_000_000 })).toBe('BAD_RESPONSE') // number, not string
    expect(bad({ outAmount: '12.5' })).toBe('BAD_RESPONSE')
    expect(bad({ outAmount: '0' })).toBe('BAD_RESPONSE')
    expect(bad({ otherAmountThreshold: '999999999999' })).toBe('BAD_RESPONSE') // minimum above the quote
    expect(bad({ slippageBps: 'auto' })).toBe('BAD_RESPONSE')
    expect(bad({ slippageBps: 20_000 })).toBe('BAD_RESPONSE')
    expect(bad({ priceImpact: 'high' })).toBe('BAD_RESPONSE')
    expect(bad({ feeBps: -1 })).toBe('BAD_RESPONSE')
    expect(bad({ transaction: 12 })).toBe('BAD_RESPONSE')
    expect(bad({ swapMode: 'ExactOut' })).toBe('BAD_RESPONSE')
  })

  it('rejects an order whose mints or taker differ from what was requested', () => {
    const good = fixtures.orderSolUsdcMetis as unknown as Record<string, unknown>
    const foreign = { ...good, outputMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' }
    expect(codeOf(() => parseOrder(foreign, { inputMint: SOL_MINT, outputMint: USDC_MINT, taker: WALLET }, 0))).toBe(
      'BAD_RESPONSE',
    )
    expect(
      codeOf(() => parseOrder(good, { inputMint: SOL_MINT, outputMint: USDC_MINT, taker: 'someoneElse' }, 0)),
    ).toBe('BAD_RESPONSE')
  })
})

describe('createJupiterClient.getOrder', () => {
  it('rejects a foreign mint before any network call', async () => {
    const fetchImpl = vi.fn()
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await expect(
      client.getOrder({
        amount: 1n,
        inputMint: SOL_MINT,
        outputMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
        taker: WALLET,
      }),
    ).rejects.toMatchObject({ code: 'MINT_NOT_ALLOWED' })
    await expect(
      client.getOrder({ amount: 1n, inputMint: SOL_MINT, outputMint: SOL_MINT, taker: WALLET }),
    ).rejects.toMatchObject({ code: 'MINT_NOT_ALLOWED' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects bad amounts, a bad taker and manual slippage above 1% before any network call', async () => {
    const fetchImpl = vi.fn()
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    const p = { amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: WALLET }
    await expect(client.getOrder({ ...p, amount: 0n })).rejects.toMatchObject({ code: 'INVALID_AMOUNT' })
    await expect(client.getOrder({ ...p, taker: 'not an address' })).rejects.toMatchObject({ code: 'NOT_CONNECTED' })
    await expect(client.getOrder({ ...p, slippageBps: 101 })).rejects.toMatchObject({ code: 'SLIPPAGE_INVALID' })
    await expect(client.getOrder({ ...p, slippageBps: 0 })).rejects.toMatchObject({ code: 'SLIPPAGE_INVALID' })
    await expect(client.getOrder({ ...p, slippageBps: 0.5 })).rejects.toMatchObject({ code: 'SLIPPAGE_INVALID' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('requests /order keyless with the documented parameters and parses the recorded reply', async () => {
    const fetchImpl = vi.fn(async () => json(fixtures.orderSolUsdcMetis))
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, now: () => 42, sleep: noSleep })
    const order = await client.getOrder({
      amount: 1_000_000n,
      inputMint: SOL_MINT,
      outputMint: USDC_MINT,
      taker: RECORDED_TAKER,
    })
    expect(order.receivedAtMs).toBe(42)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    const u = new URL(url)
    expect(u.origin + u.pathname).toBe('https://api.jup.ag/swap/v2/order')
    expect(u.searchParams.get('inputMint')).toBe(SOL_MINT)
    expect(u.searchParams.get('outputMint')).toBe(USDC_MINT)
    expect(u.searchParams.get('amount')).toBe('1000000')
    expect(u.searchParams.get('taker')).toBe(RECORDED_TAKER)
    expect(u.searchParams.get('excludeRouters')).toBe(EXCLUDED_ROUTERS)
    expect(u.searchParams.has('slippageBps')).toBe(false) // automatic slippage by default
    expect(init.method).toBe('GET')
    expect(JSON.stringify(init.headers ?? {})).not.toMatch(/api-key|authorization/i) // keyless
  })

  it('sends a manual slippage when asked, within the 1% cap', async () => {
    const fetchImpl = vi.fn(async () => json(fixtures.orderSolUsdcSlip50))
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await client
      .getOrder({
        amount: 1_000_000n,
        inputMint: SOL_MINT,
        outputMint: USDC_MINT,
        slippageBps: 100,
        taker: RECORDED_TAKER,
      })
      .catch(() => undefined)
    expect(new URL((fetchImpl.mock.calls[0] as unknown as [string])[0]).searchParams.get('slippageBps')).toBe('100')
  })

  it('retries once on a network error, then succeeds', async () => {
    let calls = 0
    const fetchImpl = vi.fn(async () => {
      calls++
      if (calls === 1) throw new TypeError('Network request failed')
      return json(fixtures.orderSolUsdcMetis)
    })
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await client.getOrder({ amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: RECORDED_TAKER })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('gives up with a plain network error after the single retry', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Network request failed')
    })
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await expect(
      client.getOrder({ amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: RECORDED_TAKER }),
    ).rejects.toMatchObject({ code: 'NETWORK' })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('does not retry on an HTTP error (recorded 400 bodies)', async () => {
    const fetchImpl = vi.fn(async () => json(fixtures.orderBadTaker, 400))
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await expect(
      client.getOrder({ amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: RECORDED_TAKER }),
    ).rejects.toMatchObject({ code: 'QUOTE_FAILED' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('maps 429 and 5xx to a network error without retrying', async () => {
    for (const status of [429, 503]) {
      const fetchImpl = vi.fn(async () => json({ error: 'x' }, status))
      const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
      await expect(
        client.getOrder({ amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: RECORDED_TAKER }),
      ).rejects.toMatchObject({ code: 'NETWORK' })
      expect(fetchImpl).toHaveBeenCalledTimes(1)
    }
  })

  it('times out a hung request and retries once', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_res, rej) => init.signal?.addEventListener('abort', () => rej(new Error('aborted')))),
    )
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, orderTimeoutMs: 20, sleep: noSleep })
    await expect(
      client.getOrder({ amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: RECORDED_TAKER }),
    ).rejects.toMatchObject({ code: 'NETWORK' })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('maps a 200 whose body is not JSON to a bad-response error', async () => {
    const fetchImpl = vi.fn(async () => new Response('<html>', { status: 200 }))
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await expect(
      client.getOrder({ amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: RECORDED_TAKER }),
    ).rejects.toMatchObject({ code: 'BAD_RESPONSE' })
  })
})

describe('execute error mapping', () => {
  it('maps the recorded /execute rejections', () => {
    // Recorded 2026-12-10T10:01:44Z: unsigned transaction -> -1003, unknown requestId -> -1.
    expect(codeOf(() => parseExecute(400, fixtures.execUnsigned))).toBe('EXECUTE_FAILED')
    expect(codeOf(() => parseExecute(400, fixtures.execBadId))).toBe('QUOTE_EXPIRED')
  })

  it('maps each documented code', () => {
    const code = (c: number, text = '') => mapExecuteFailure(c, text).code
    expect(code(-1)).toBe('QUOTE_EXPIRED')
    expect(code(-1005)).toBe('QUOTE_EXPIRED')
    expect(code(-2003)).toBe('QUOTE_EXPIRED')
    expect(code(-1001)).toBe('EXECUTE_UNKNOWN')
    expect(code(-2001)).toBe('EXECUTE_UNKNOWN')
    for (const c of [-2, -3, -1000, -1002, -1003, -1004, -2000, -2002, -2004]) expect(code(c)).toBe('EXECUTE_FAILED')
  })

  it('picks a friendlier message from Jupiter text (heuristic, labelled as such in the code)', () => {
    expect(mapExecuteFailure(-1000, 'custom program error: 0x1771').code).toBe('SLIPPAGE_EXCEEDED')
    expect(mapExecuteFailure(-1000, 'Slippage tolerance exceeded').code).toBe('SLIPPAGE_EXCEEDED')
    expect(
      mapExecuteFailure(
        -1000,
        'Attempt to debit an account but found no record of a prior credit. insufficient lamports 5',
      ).code,
    ).toBe('INSUFFICIENT_SOL_FEES')
    expect(mapExecuteFailure(-1000, 'insufficient funds').code).toBe('INSUFFICIENT_FUNDS')
    expect(mapExecuteFailure(-1000, 'something else').code).toBe('EXECUTE_FAILED')
  })

  // Documented shape (Jupiter docs, "Execute Transaction"), NOT a recording: a real success needs a real swap.
  const SIG = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW'
  it('parses a documented success shape (not recorded)', () => {
    const r = parseExecute(200, {
      code: 0,
      inputAmountResult: '1000000',
      outputAmountResult: '2103',
      signature: SIG,
      slot: '1',
      status: 'Success',
      totalInputAmount: '1000000',
      totalOutputAmount: '2101',
    })
    expect(r.signature).toBe(SIG)
    expect(r.totalOutputAmount).toBe('2101')
  })

  it('treats a success without a valid signature, an unknown status and a 500 as unknown outcomes', () => {
    expect(codeOf(() => parseExecute(200, { code: 0, status: 'Success' }))).toBe('EXECUTE_UNKNOWN')
    expect(codeOf(() => parseExecute(200, { signature: 'short', status: 'Success' }))).toBe('EXECUTE_UNKNOWN')
    expect(codeOf(() => parseExecute(200, { status: 'Pending' }))).toBe('EXECUTE_UNKNOWN')
    expect(codeOf(() => parseExecute(500, { error: 'boom', signature: SIG }))).toBe('EXECUTE_UNKNOWN')
    expect(codeOf(() => parseExecute(200, 'not an object'))).toBe('EXECUTE_UNKNOWN')
  })

  it('keeps the signature on a failed execute so the user can check it', () => {
    try {
      parseExecute(200, { code: -1000, error: 'failed to land', signature: SIG, status: 'Failed' })
    } catch (e) {
      expect((e as SwapError).signature).toBe(SIG)
    }
  })
})

describe('createJupiterClient.execute', () => {
  const SIG = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW'

  it('posts the documented body once and returns the signature', async () => {
    const fetchImpl = vi.fn(async () => json({ code: 0, signature: SIG, status: 'Success' }))
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    const r = await client.execute({ requestId: 'req-1', signedTransaction: 'AAAA' })
    expect(r.signature).toBe(SIG)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.jup.ag/swap/v2/execute')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ requestId: 'req-1', signedTransaction: 'AAAA' })
  })

  it('NEVER retries: a network error is an unknown outcome after exactly one call', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Network request failed')
    })
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await expect(client.execute({ requestId: 'r', signedTransaction: 'AAAA' })).rejects.toMatchObject({
      code: 'EXECUTE_UNKNOWN',
    })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('NEVER retries a server error either', async () => {
    const fetchImpl = vi.fn(async () => json({ error: 'x' }, 500))
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: noSleep })
    await expect(client.execute({ requestId: 'r', signedTransaction: 'AAAA' })).rejects.toMatchObject({
      code: 'EXECUTE_UNKNOWN',
    })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})
