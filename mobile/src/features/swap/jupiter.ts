// Jupiter Swap V2 client (ADR 0004 §3): GET /order, POST /execute. Keyless (no API key anywhere in the app).
// Docs: https://developers.jup.ag/docs/swap/order-and-execute and /docs/api-reference/swap/{order,execute}.
//
// Rules implemented here:
//  - the mint allow-list is enforced BEFORE any network call;
//  - deadlines on every call that cover reading the body, a body size cap, and no redirects (SW-06); ONE retry on a
//    network error for /order only; /execute is never retried;
//  - the order is bound to the request (pair, taker AND the exact-in amount, SW-02);
//  - an /execute outcome counts as success only when it is `Success`, documented code 0, and names the signature the app
//    derived itself from the wallet's bytes (SW-04). Everything else is UNCONFIRMED and reconciled on mainnet;
//  - responses are parsed defensively and unknown shapes are errors (nothing is signed on a parse failure);
//  - Jupiter's text is data: it is kept as truncated `detail`, never shown as an instruction.
// Pure logic: no React or React Native imports.

import { SwapError, type SwapErrorCode } from './errors'
import { readBodyWithin } from './chain'
import { assertSwapEnabled } from './flags'
import { assertAllowedPair } from './tokens'

export const JUPITER_BASE_URL = 'https://api.jup.ag/swap/v2'
export const MAX_MANUAL_SLIPPAGE_BPS = 100 // 1% cap (ADR 0004 §4)
const MAX_ORDER_BODY_BYTES = 256 * 1024
const MAX_EXECUTE_BODY_BYTES = 64 * 1024

// Routers whose transactions this app cannot verify before signing are excluded from the request. Only `metis`
// (the Jupiter v6 program) is verified by verify.ts; see the handoff for the price-competition trade-off.
export const EXCLUDED_ROUTERS = 'jupiterz,dflow,okx'

export interface JupiterOrder {
  requestId: string
  router: string
  mode: string | null
  inputMint: string
  outputMint: string
  inAmount: bigint
  outAmount: bigint
  otherAmountThreshold: bigint // minimum received after slippage
  slippageBps: number
  priceImpactPct: number // magnitude in percent (always >= 0); the sign Jupiter returns is not relied on
  feeBps: number
  feeMint: string | null
  routeLabels: string[]
  signatureFeePayer: string | null
  gasless: boolean
  transactionVersion: number | null
  lastValidBlockHeight: string | null
  inUsdValue: number | null
  outUsdValue: number | null
  transaction: string // base64, non-empty (an order without one is an error, never returned)
  receivedAtMs: number
}

// `confirmed`: Jupiter reported Success with code 0 for exactly the locally derived signature.
// `unconfirmed`: anything else (errors, timeouts, unreadable or mismatched replies). The swap may or may not land; the
// caller keeps it pending and reconciles it on mainnet. `hint` is Jupiter's code/text, data only.
export type ExecuteOutcome =
  { status: 'confirmed'; signature: string } | { status: 'unconfirmed'; hint: string; code: number | null }

export interface OrderParams {
  inputMint: string
  outputMint: string
  amount: bigint // base units of the input token
  taker: string
  slippageBps?: number // omit for Jupiter's automatic slippage; manual is capped at 1%
}

export interface JupiterClientOptions {
  baseUrl?: string
  fetchImpl?: typeof fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  orderTimeoutMs?: number
  executeTimeoutMs?: number
}

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const UINT = /^\d{1,30}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bad(detail: string): never {
  throw new SwapError('BAD_RESPONSE', detail)
}

function reqString(o: Record<string, unknown>, key: string): string {
  const v = o[key]
  if (typeof v !== 'string' || v.length === 0) bad(`${key} missing`)
  return v
}

function reqUint(o: Record<string, unknown>, key: string): bigint {
  const v = o[key]
  if (typeof v !== 'string' || !UINT.test(v)) bad(`${key} not an integer string`)
  return BigInt(v)
}

function reqNumber(o: Record<string, unknown>, key: string): number {
  const v = o[key]
  if (typeof v !== 'number' || !Number.isFinite(v)) bad(`${key} not a number`)
  return v
}

function optNumber(o: Record<string, unknown>, key: string): number | null {
  const v = o[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function optString(o: Record<string, unknown>, key: string): string | null {
  const v = o[key]
  return typeof v === 'string' && v.length > 0 ? v : null
}

// /order error codes when `transaction` is "" (docs, "/order error codes"): 1 insufficient funds, 2 insufficient SOL
// for gas, 3 swap below the gasless minimum (JupiterZ differs, but that router is excluded from our requests).
function orderErrorToCode(errorCode: unknown): SwapErrorCode {
  if (errorCode === 1) return 'INSUFFICIENT_FUNDS'
  if (errorCode === 2 || errorCode === 3) return 'INSUFFICIENT_SOL_FEES'
  return 'QUOTE_FAILED'
}

export function parseOrder(
  body: unknown,
  expected: { inputMint: string; outputMint: string; taker: string; amount?: bigint },
  receivedAtMs: number,
): JupiterOrder {
  if (!isRecord(body)) bad('order is not an object')
  const transaction = body.transaction
  if (transaction === '' || transaction === null || transaction === undefined) {
    // A quote exists but no transaction can be built (or no taker echoed): never sign. Map documented codes.
    if (transaction === '') throw new SwapError(orderErrorToCode(body.errorCode), `errorCode ${String(body.errorCode)}`)
    throw new SwapError('QUOTE_FAILED', 'no transaction in order')
  }
  if (typeof transaction !== 'string') bad('transaction not a string')

  const inputMint = reqString(body, 'inputMint')
  const outputMint = reqString(body, 'outputMint')
  if (inputMint !== expected.inputMint || outputMint !== expected.outputMint) bad('order mints differ from the request')
  const taker = body.taker
  if (typeof taker !== 'string' || taker !== expected.taker) bad('order taker differs from the request')
  if (body.swapMode !== undefined && body.swapMode !== 'ExactIn') bad('unsupported swap mode')

  const inAmount = reqUint(body, 'inAmount')
  const outAmount = reqUint(body, 'outAmount')
  const otherAmountThreshold = reqUint(body, 'otherAmountThreshold')
  if (inAmount <= 0n || outAmount <= 0n) bad('zero amount')
  if (expected.amount !== undefined && inAmount !== expected.amount) bad('order amount differs from the request')
  if (otherAmountThreshold > outAmount) bad('minimum received above quoted output')

  const slippageBps = reqNumber(body, 'slippageBps')
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 10_000) bad('slippageBps out of range')
  const priceImpact = reqNumber(body, 'priceImpact')
  const feeBps = reqNumber(body, 'feeBps')
  if (feeBps < 0 || feeBps > 10_000) bad('feeBps out of range')

  const routePlan = body.routePlan
  const routeLabels: string[] = []
  if (Array.isArray(routePlan)) {
    for (const step of routePlan) {
      const label = isRecord(step) && isRecord(step.swapInfo) ? step.swapInfo.label : undefined
      if (typeof label === 'string' && label.length > 0 && label.length <= 40) routeLabels.push(label)
    }
  }

  return {
    feeBps,
    feeMint: optString(body, 'feeMint'),
    gasless: body.gasless === true,
    inAmount,
    inUsdValue: optNumber(body, 'inUsdValue'),
    inputMint,
    lastValidBlockHeight: optString(body, 'lastValidBlockHeight'),
    mode: optString(body, 'mode'),
    otherAmountThreshold,
    outAmount,
    outUsdValue: optNumber(body, 'outUsdValue'),
    outputMint,
    priceImpactPct: Math.abs(priceImpact),
    receivedAtMs,
    requestId: reqString(body, 'requestId'),
    routeLabels,
    router: reqString(body, 'router'),
    signatureFeePayer: optString(body, 'signatureFeePayer'),
    slippageBps,
    transaction,
    transactionVersion: optNumber(body, 'transactionVersion'),
  }
}

// SW-04: /execute is a submission channel, not a source of truth. Only HTTP 200 + status Success + code 0 + the exact
// signature computed locally from the signed bytes counts as confirmed. Every other reply (documented failure codes
// included: Jupiter may report "failed" for a transaction that still lands) is UNCONFIRMED and reconciled on mainnet.
export function parseExecute(httpStatus: number, body: unknown, expectedSignature: string): ExecuteOutcome {
  if (!isRecord(body)) return { code: null, hint: `http ${httpStatus}, unreadable body`, status: 'unconfirmed' }
  const code = typeof body.code === 'number' && Number.isInteger(body.code) ? body.code : null
  const text = typeof body.error === 'string' ? body.error.slice(0, 80) : ''
  if (
    httpStatus === 200 &&
    body.status === 'Success' &&
    code === 0 &&
    typeof body.signature === 'string' &&
    body.signature === expectedSignature
  ) {
    return { signature: expectedSignature, status: 'confirmed' }
  }
  const mismatch =
    typeof body.signature === 'string' && body.signature !== expectedSignature ? ' signature mismatch' : ''
  return {
    code,
    hint: `http ${httpStatus} ${String(body.status ?? '')} ${text}${mismatch}`.trim(),
    status: 'unconfirmed',
  }
}

export function createJupiterClient(options: JupiterClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? JUPITER_BASE_URL).replace(/\/$/, '')
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const now = options.now ?? (() => Date.now())
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const orderTimeoutMs = options.orderTimeoutMs ?? 10_000
  const executeTimeoutMs = options.executeTimeoutMs ?? 45_000

  // One deadline for the whole exchange: connect, headers AND body. The body is size-capped; redirects are refused so a
  // signed body can never be forwarded to another URL. Returns the status and parsed JSON (undefined if unreadable);
  // throws only when no response arrived in time.
  async function exchange(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    maxBytes: number,
  ): Promise<{ status: number; body: unknown }> {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(new Error('timeout'))
      }, timeoutMs)
    })
    try {
      const res = await Promise.race([
        doFetch(url, { ...init, redirect: 'error', signal: controller.signal }),
        deadline,
      ])
      // A body that does not arrive before the deadline is a timeout (thrown); an oversized or non-JSON body is an
      // unreadable reply (undefined).
      const text = await readBodyWithin(res, maxBytes, deadline).catch((e: unknown) => {
        if (e instanceof Error && e.message === 'timeout') throw e
        return undefined
      })
      let body: unknown
      try {
        body = text === undefined ? undefined : JSON.parse(text)
      } catch {
        body = undefined
      }
      return { body, status: res.status }
    } finally {
      clearTimeout(timer)
    }
  }

  async function getOrder(params: OrderParams): Promise<JupiterOrder> {
    assertSwapEnabled('getOrder') // kill switch: no request at all while swap is off
    // 1. Allow-list first: no request is made for any other token.
    const { input, output } = assertAllowedPair(params.inputMint, params.outputMint)
    if (typeof params.amount !== 'bigint' || params.amount <= 0n) throw new SwapError('INVALID_AMOUNT')
    if (!BASE58_ADDRESS.test(params.taker)) throw new SwapError('NOT_CONNECTED', 'taker is not an address')
    if (params.slippageBps !== undefined) {
      if (
        !Number.isInteger(params.slippageBps) ||
        params.slippageBps < 1 ||
        params.slippageBps > MAX_MANUAL_SLIPPAGE_BPS
      ) {
        throw new SwapError('SLIPPAGE_INVALID')
      }
    }

    const query = new URLSearchParams({
      amount: params.amount.toString(),
      excludeRouters: EXCLUDED_ROUTERS,
      inputMint: input.mint,
      outputMint: output.mint,
      taker: params.taker,
    })
    if (params.slippageBps !== undefined) query.set('slippageBps', String(params.slippageBps))
    const url = `${baseUrl}/order?${query.toString()}`

    let res: { status: number; body: unknown } | undefined
    for (let attempt = 0; attempt < 2 && !res; attempt++) {
      try {
        res = await exchange(
          url,
          { headers: { accept: 'application/json' }, method: 'GET' },
          orderTimeoutMs,
          MAX_ORDER_BODY_BYTES,
        )
      } catch {
        // Network error or timeout: retry once, GET /order moves no funds. HTTP status errors are NOT retried.
        if (attempt === 1) throw new SwapError('NETWORK', 'order request failed twice')
        await sleep(300)
      }
    }
    if (!res) throw new SwapError('NETWORK', 'no response')

    const body = res.body
    const receivedAtMs = now()
    if (res.status === 200)
      return parseOrder(
        body,
        { amount: params.amount, inputMint: input.mint, outputMint: output.mint, taker: params.taker },
        receivedAtMs,
      )
    const text = isRecord(body) && typeof body.error === 'string' ? body.error : ''
    if (res.status === 429) throw new SwapError('NETWORK', 'rate limited by Jupiter')
    if (res.status >= 500) throw new SwapError('NETWORK', `http ${res.status}`)
    // 4xx: documented body is { error }. Pick a friendlier message for the two shapes we have recorded.
    if (/insufficient funds/i.test(text)) throw new SwapError('INSUFFICIENT_FUNDS', text)
    throw new SwapError('QUOTE_FAILED', `http ${res.status} ${text}`)
  }

  // Never retried: a second POST could not be told apart from a duplicate submission. Never throws after the POST was
  // attempted: every failure is an UNCONFIRMED outcome that the caller reconciles on mainnet.
  async function execute(params: {
    signedTransaction: string
    requestId: string
    expectedSignature: string
  }): Promise<ExecuteOutcome> {
    assertSwapEnabled('execute') // kill switch: never POST while swap is off
    if (!params.signedTransaction || !params.requestId || !params.expectedSignature)
      throw new SwapError('BAD_RESPONSE', 'execute needs a signed transaction, requestId and signature')
    try {
      const res = await exchange(
        `${baseUrl}/execute`,
        {
          body: JSON.stringify({ requestId: params.requestId, signedTransaction: params.signedTransaction }),
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          method: 'POST',
        },
        executeTimeoutMs,
        MAX_EXECUTE_BODY_BYTES,
      )
      return parseExecute(res.status, res.body, params.expectedSignature)
    } catch {
      return { code: null, hint: 'execute request failed or timed out', status: 'unconfirmed' }
    }
  }

  return { execute, getOrder }
}

export type JupiterClient = ReturnType<typeof createJupiterClient>
