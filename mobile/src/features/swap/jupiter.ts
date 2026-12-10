// Jupiter Swap V2 client (ADR 0004 §3): GET /order, POST /execute. Keyless (no API key anywhere in the app).
// Docs: https://developers.jup.ag/docs/swap/order-and-execute and /docs/api-reference/swap/{order,execute}.
//
// Rules implemented here:
//  - the mint allow-list is enforced BEFORE any network call;
//  - timeouts on every call; ONE retry on a network error for /order only; /execute is never retried;
//  - responses are parsed defensively and unknown shapes are errors (nothing is signed on a parse failure);
//  - Jupiter's text is data: it is kept as truncated `detail`, never shown as an instruction.
// Pure logic: no React or React Native imports.

import { SwapError, type SwapErrorCode } from './errors'
import { assertSwapEnabled } from './flags'
import { assertAllowedPair } from './tokens'

export const JUPITER_BASE_URL = 'https://api.jup.ag/swap/v2'
export const MAX_MANUAL_SLIPPAGE_BPS = 100 // 1% cap (ADR 0004 §4)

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

export interface ExecuteResult {
  signature: string
  slot: string | null
  totalInputAmount: string | null
  totalOutputAmount: string | null
}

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
const BASE58_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/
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
  expected: { inputMint: string; outputMint: string; taker: string },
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

// Heuristics on Jupiter's free-text `error`, used only to pick a friendlier message when no documented code applies.
const SLIPPAGE_TEXT = /slippage|0x1771|\b6001\b/i
const FEES_TEXT = /insufficient lamports|insufficient funds for (fee|rent)|InsufficientFundsForFee/i
const FUNDS_TEXT = /insufficient funds|insufficient balance|0x1\b/i

// /execute documented codes: -1 missing cached order, -2 invalid signed tx, -3 invalid message bytes,
// -1000 failed to land, -1001 unknown, -1002 invalid tx, -1003 not fully signed, -1004 invalid block height,
// -1005 expired before landing, -2000 RFQ failed to land, -2001 RFQ unknown, -2002 RFQ invalid payload,
// -2003 RFQ quote expired, -2004 RFQ swap rejected.
export function mapExecuteFailure(code: unknown, text: unknown, signature?: string): SwapError {
  const detail = `code ${String(code)} ${typeof text === 'string' ? text : ''}`.trim()
  const msg = typeof text === 'string' ? text : ''
  if (code === -1 || code === -1005 || code === -2003) return new SwapError('QUOTE_EXPIRED', detail, signature)
  if (code === -1001 || code === -2001) return new SwapError('EXECUTE_UNKNOWN', detail, signature)
  if (SLIPPAGE_TEXT.test(msg)) return new SwapError('SLIPPAGE_EXCEEDED', detail, signature)
  if (FEES_TEXT.test(msg)) return new SwapError('INSUFFICIENT_SOL_FEES', detail, signature)
  if (FUNDS_TEXT.test(msg)) return new SwapError('INSUFFICIENT_FUNDS', detail, signature)
  return new SwapError('EXECUTE_FAILED', detail, signature)
}

export function parseExecute(httpStatus: number, body: unknown): ExecuteResult {
  if (!isRecord(body)) {
    // A non-JSON or non-object reply after submitting: the outcome is unknown.
    throw new SwapError('EXECUTE_UNKNOWN', `http ${httpStatus}, unreadable body`)
  }
  const signature =
    typeof body.signature === 'string' && BASE58_SIGNATURE.test(body.signature) ? body.signature : undefined
  if (httpStatus === 200) {
    if (body.status === 'Success') {
      if (!signature) throw new SwapError('EXECUTE_UNKNOWN', 'success without a valid signature')
      return {
        signature,
        slot: optString(body, 'slot'),
        totalInputAmount: optString(body, 'totalInputAmount'),
        totalOutputAmount: optString(body, 'totalOutputAmount'),
      }
    }
    if (body.status === 'Failed') throw mapExecuteFailure(body.code, body.error, signature)
    throw new SwapError('EXECUTE_UNKNOWN', 'unknown status', signature)
  }
  if (httpStatus === 400) throw mapExecuteFailure(body.code, body.error, signature)
  // 500 and anything else: Jupiter may or may not have landed it. Never suggest an automatic retry.
  throw new SwapError('EXECUTE_UNKNOWN', `http ${httpStatus}`, signature)
}

export function createJupiterClient(options: JupiterClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? JUPITER_BASE_URL).replace(/\/$/, '')
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const now = options.now ?? (() => Date.now())
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const orderTimeoutMs = options.orderTimeoutMs ?? 10_000
  const executeTimeoutMs = options.executeTimeoutMs ?? 45_000

  async function timedFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      return await doFetch(url, { ...init, signal: controller.signal })
    } finally {
      clearTimeout(timer)
    }
  }

  async function readJson(res: Response): Promise<unknown> {
    try {
      return await res.json()
    } catch {
      return undefined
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

    let res: Response | undefined
    for (let attempt = 0; attempt < 2 && !res; attempt++) {
      try {
        res = await timedFetch(url, { headers: { accept: 'application/json' }, method: 'GET' }, orderTimeoutMs)
      } catch {
        // Network error or timeout: retry once, GET /order moves no funds. HTTP status errors are NOT retried.
        if (attempt === 1) throw new SwapError('NETWORK', 'order request failed twice')
        await sleep(300)
      }
    }
    if (!res) throw new SwapError('NETWORK', 'no response')

    const body = await readJson(res)
    const receivedAtMs = now()
    if (res.status === 200)
      return parseOrder(body, { inputMint: input.mint, outputMint: output.mint, taker: params.taker }, receivedAtMs)
    const text = isRecord(body) && typeof body.error === 'string' ? body.error : ''
    if (res.status === 429) throw new SwapError('NETWORK', 'rate limited by Jupiter')
    if (res.status >= 500) throw new SwapError('NETWORK', `http ${res.status}`)
    // 4xx: documented body is { error }. Pick a friendlier message for the two shapes we have recorded.
    if (/insufficient funds/i.test(text)) throw new SwapError('INSUFFICIENT_FUNDS', text)
    throw new SwapError('QUOTE_FAILED', `http ${res.status} ${text}`)
  }

  // Never retried: a second POST could not be told apart from a duplicate submission.
  async function execute(params: { signedTransaction: string; requestId: string }): Promise<ExecuteResult> {
    assertSwapEnabled('execute') // kill switch: never POST while swap is off
    if (!params.signedTransaction || !params.requestId)
      throw new SwapError('BAD_RESPONSE', 'execute needs a signed transaction and requestId')
    let res: Response
    try {
      res = await timedFetch(
        `${baseUrl}/execute`,
        {
          body: JSON.stringify({ requestId: params.requestId, signedTransaction: params.signedTransaction }),
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          method: 'POST',
        },
        executeTimeoutMs,
      )
    } catch {
      // The request may have reached Jupiter before the connection dropped: the outcome is unknown.
      throw new SwapError('EXECUTE_UNKNOWN', 'execute request failed or timed out')
    }
    return parseExecute(res.status, await readJson(res))
  }

  return { execute, getOrder }
}

export type JupiterClient = ReturnType<typeof createJupiterClient>
