import { getBase64Encoder, getTransactionDecoder, type Transaction } from '@solana/kit'
import { describe, expect, it, vi } from 'vitest'

import { fixtures } from './__fixtures__'
import {
  createSwapController,
  EXPLORER_TX_URL,
  MAINNET_CLUSTER_ID,
  type QuoteRequest,
  type SwapStatus,
} from './controller'
import { SwapError } from './errors'
import { mapExecuteFailure, type JupiterOrder } from './jupiter'
import type { Balances } from './review'
import { enableSwapFlagForTests, fakeSign, orderOf, rawSolUsdc, WALLET } from './test-utils'

enableSwapFlagForTests()

const SIG = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW'
const REQ: QuoteRequest = { amountBase: 1_000_000n, input: 'SOL', output: 'USDC' }
const BAL: Balances = { SOL: 2_000_000_000n, USDC: 5_000_000n }

const mwaDecline = () =>
  Object.assign(new Error('User declined to authorize transactions'), {
    code: -3,
    name: 'SolanaMobileWalletAdapterProtocolError',
  })

function harness(
  opts: Partial<{
    wallet: { address: string | null; clusterId: string | null }
    balances: Balances
    rawOrder: Record<string, unknown>
    sign: (tx: Transaction) => Promise<Transaction>
    execute: () => Promise<unknown>
    getOrder: () => Promise<JupiterOrder>
  }> = {},
) {
  const clock = { now: 1_000_000 }
  const wallet = opts.wallet ?? { address: WALLET, clusterId: MAINNET_CLUSTER_ID }
  const getOrder = vi.fn(opts.getOrder ?? (async () => orderOf(opts.rawOrder ?? rawSolUsdc, clock.now)))
  const execute = vi.fn(
    opts.execute ?? (async () => ({ signature: SIG, slot: '1', totalInputAmount: null, totalOutputAmount: null })),
  )
  const sign = vi.fn(opts.sign ?? (async (tx: Transaction) => fakeSign(tx)))
  const controller = createSwapController({
    getContext: () => ({ balances: opts.balances ?? BAL, signal: null, usdPerSol: 100 }),
    getWallet: () => wallet,
    jupiter: { execute: execute as never, getOrder: getOrder as never },
    now: () => clock.now,
    signTransactions: sign as never,
  })
  const seen: SwapStatus[] = []
  controller.subscribe(() => {
    const s = controller.getState().status
    if (seen[seen.length - 1] !== s) seen.push(s)
  })
  return { clock, controller, execute, getOrder, seen, sign, wallet }
}

describe('happy path (mocked wallet and Jupiter; no real swap)', () => {
  it('goes quoting → review → awaiting-wallet → executing → success with a signature and explorer link', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().status).toBe('review')
    expect(h.controller.getState().review?.pay.symbol).toBe('SOL')

    expect(await h.controller.confirmAndSign()).toBe('done')
    expect(h.seen).toEqual(['quoting', 'review', 'awaiting-wallet', 'executing', 'success'])
    const s = h.controller.getState()
    expect(s.success?.signature).toBe(SIG)
    expect(s.success?.explorerUrl).toBe(`${EXPLORER_TX_URL}${SIG}`)
    expect(s.success?.paid).toEqual({ base: 1_000_000n, symbol: 'SOL' })
    expect(s.success?.received).toEqual({ base: 59_679n, symbol: 'USDC' }) // the quote, since execute reported none
    expect(s.success?.receivedFromExecute).toBe(false)
  })

  it('uses signTransactions (not sign-and-send) exactly once, then executes once with the signed wire bytes', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.sign).toHaveBeenCalledTimes(1)
    expect(h.execute).toHaveBeenCalledTimes(1)
    const call = (h.execute.mock.calls[0] as unknown as [{ requestId: string; signedTransaction: string }])[0]
    expect(call.requestId).toBe(String(rawSolUsdc.requestId))
    const wire = getTransactionDecoder().decode(getBase64Encoder().encode(call.signedTransaction))
    expect(wire.signatures[WALLET as never]).not.toBeNull()
  })

  it('reports the amounts Jupiter says landed when it provides them', async () => {
    const h = harness({
      execute: async () => ({ signature: SIG, slot: '1', totalInputAmount: '1000000', totalOutputAmount: '59600' }),
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().success).toMatchObject({
      received: { base: 59_600n, symbol: 'USDC' },
      receivedFromExecute: true,
    })
  })

  it('passes a manual slippage through to the quote and shows it as manual', async () => {
    const h = harness()
    await h.controller.requestQuote({ ...REQ, slippageBps: 50 })
    expect((h.getOrder.mock.calls[0] as unknown as [{ slippageBps: number }])[0].slippageBps).toBe(50)
    expect(h.controller.getState().review?.slippage.mode).toBe('manual')
  })
})

describe('refuses before quoting', () => {
  it('not connected', async () => {
    const h = harness({ wallet: { address: null, clusterId: MAINNET_CLUSTER_ID } })
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState()).toMatchObject({ error: { code: 'NOT_CONNECTED' }, status: 'error' })
    expect(h.getOrder).not.toHaveBeenCalled()
  })

  it('wallet or app on devnet: wrong-cluster error, no network call, never signs', async () => {
    const h = harness({ wallet: { address: WALLET, clusterId: 'solana:devnet' } })
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().error?.code).toBe('WRONG_CLUSTER')
    expect(h.controller.getState().error?.message).toMatch(/mainnet/)
    expect(h.getOrder).not.toHaveBeenCalled()
    expect(h.sign).not.toHaveBeenCalled()
  })

  it('the same token on both sides (allow-list)', async () => {
    const h = harness()
    await h.controller.requestQuote({ ...REQ, output: 'SOL' })
    expect(h.controller.getState().error?.code).toBe('MINT_NOT_ALLOWED')
    expect(h.getOrder).not.toHaveBeenCalled()
  })

  it('a balance that cannot cover the amount plus the fee reserve', async () => {
    const h = harness({ balances: { SOL: 1_005_000_000n, USDC: 0n } })
    await h.controller.requestQuote(REQ) // 0.001 SOL: fine
    expect(h.controller.getState().status).toBe('review')
    const poor = harness({ balances: { SOL: 5_000_000n, USDC: 0n } })
    await poor.controller.requestQuote(REQ)
    expect(poor.controller.getState().error?.code).toBe('INSUFFICIENT_SOL_FEES')
    expect(poor.getOrder).not.toHaveBeenCalled()
  })

  it('refuses an order whose transaction fails the safety checks and never reaches review', async () => {
    const h = harness({ rawOrder: fixtures.orderSolUsdc as unknown as Record<string, unknown> }) // recorded dflow order
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState()).toMatchObject({ error: { code: 'VERIFY_FAILED' }, review: null, status: 'error' })
    await h.controller.confirmAndSign()
    expect(h.sign).not.toHaveBeenCalled()
  })
})

describe('quote expiry', () => {
  it('a quote older than 30 s is refreshed and shown again, not signed', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    h.clock.now += 30_001
    expect(await h.controller.confirmAndSign()).toBe('refreshed')
    expect(h.sign).not.toHaveBeenCalled()
    expect(h.execute).not.toHaveBeenCalled()
    expect(h.getOrder).toHaveBeenCalledTimes(2)
    const s = h.controller.getState()
    expect(s.status).toBe('review') // the user reviews the new numbers and must confirm again
    expect(s.review?.quoteReceivedAtMs).toBe(h.clock.now)
  })

  it('a quote of exactly 30 s is still signed', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    h.clock.now += 30_000
    expect(await h.controller.confirmAndSign()).toBe('done')
    expect(h.sign).toHaveBeenCalledTimes(1)
  })

  it('maps Jupiter saying the order expired (-1005) to the plain "quote expired" message', async () => {
    const h = harness({
      execute: async () => {
        throw mapExecuteFailure(-1005, 'Transaction expired before it landed')
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error).toMatchObject({
      code: 'QUOTE_EXPIRED',
      message: 'This quote expired. Get a new quote to continue.',
    })
  })
})

describe('price impact', () => {
  it('above 5%: shown, but signing is refused and the wallet is never opened', async () => {
    const h = harness({ rawOrder: { ...rawSolUsdc, priceImpact: -6.2 } })
    await h.controller.requestQuote(REQ)
    const review = h.controller.getState().review
    expect(review).toMatchObject({ canSwap: false, impact: 'block' })
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.code).toBe('PRICE_IMPACT_BLOCKED')
    expect(h.sign).not.toHaveBeenCalled()
    expect(h.execute).not.toHaveBeenCalled()
  })

  it('between 1% and 5%: a warning, but the swap may go ahead', async () => {
    const h = harness({ rawOrder: { ...rawSolUsdc, priceImpact: -2.5 } })
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().review).toMatchObject({ canSwap: true, impact: 'warn' })
    await h.controller.confirmAndSign()
    expect(h.controller.getState().status).toBe('success')
  })
})

describe('declined in the wallet', () => {
  it('shows the plain decline message; nothing is executed; a new quote can be requested', async () => {
    const h = harness({
      sign: async () => {
        throw mwaDecline()
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.seen).toEqual(['quoting', 'review', 'awaiting-wallet', 'error'])
    expect(h.controller.getState().error).toMatchObject({
      code: 'DECLINED',
      message: 'You declined in your wallet. Nothing was signed or sent.',
    })
    expect(h.execute).not.toHaveBeenCalled()
    expect(await h.controller.confirmAndSign()).toBe('ignored') // the old transaction cannot be re-signed from the error state
    await h.controller.retryQuote()
    expect(h.controller.getState().status).toBe('review')
  })

  it('a wallet on the wrong network is reported as such', async () => {
    const h = harness({
      sign: async () => {
        throw Object.assign(new Error('Cluster mismatch: wallet is on devnet'), { code: -1 })
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.code).toBe('WRONG_CLUSTER')
  })
})

describe('what the wallet returns is checked too', () => {
  it('a wallet that returns a different message than the one verified: not executed', async () => {
    const h = harness({
      sign: async (tx) => {
        const messageBytes = new Uint8Array(tx.messageBytes)
        messageBytes[messageBytes.length - 1] = (messageBytes[messageBytes.length - 1]! + 1) & 0xff
        return { messageBytes, signatures: { [WALLET]: new Uint8Array(64).fill(7) } } as never
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.code).toBe('VERIFY_FAILED')
    expect(h.execute).not.toHaveBeenCalled()
  })

  it('a wallet that returns no signature: not executed', async () => {
    const h = harness({
      sign: async (tx) => ({ messageBytes: tx.messageBytes, signatures: { [WALLET]: null } }) as never,
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.code).toBe('VERIFY_FAILED')
    expect(h.execute).not.toHaveBeenCalled()
  })
})

describe('execute error mapping', () => {
  const run = async (failure: SwapError) => {
    const h = harness({
      execute: async () => {
        throw failure
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    return h
  }

  it('slippage exceeded', async () => {
    const h = await run(mapExecuteFailure(-1000, 'custom program error: 0x1771'))
    expect(h.controller.getState().error?.code).toBe('SLIPPAGE_EXCEEDED')
    expect(h.controller.getState().error?.message).toMatch(/price moved more than your slippage/)
  })

  it('insufficient SOL for fees', async () => {
    const h = await run(mapExecuteFailure(-1000, 'Attempt to debit an account: insufficient lamports 5000'))
    expect(h.controller.getState().error?.code).toBe('INSUFFICIENT_SOL_FEES')
  })

  it('a dropped connection after approval is "unknown", is not retried, and asks the user to check their wallet', async () => {
    const h = await run(new SwapError('EXECUTE_UNKNOWN', 'timeout'))
    expect(h.execute).toHaveBeenCalledTimes(1)
    expect(h.controller.getState().error?.message).toMatch(/Check your wallet activity before trying again/)
  })

  it('a landed-but-failed swap keeps its signature for the user to check', async () => {
    const h = await run(mapExecuteFailure(-1000, 'failed to land', SIG))
    expect(h.controller.getState().error?.signature).toBe(SIG)
  })
})

describe('re-entrancy and late results', () => {
  it('two taps on Swap open the wallet once and execute once', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    const [a, b] = await Promise.all([h.controller.confirmAndSign(), h.controller.confirmAndSign()])
    expect([a, b].sort()).toEqual(['done', 'ignored'])
    expect(h.sign).toHaveBeenCalledTimes(1)
    expect(h.execute).toHaveBeenCalledTimes(1)
  })

  it('confirming without a quote does nothing', async () => {
    const h = harness()
    expect(await h.controller.confirmAndSign()).toBe('ignored')
    expect(h.sign).not.toHaveBeenCalled()
  })

  it('a slow older quote cannot overwrite a newer one', async () => {
    let release: (o: JupiterOrder) => void = () => undefined
    let n = 0
    const h = harness({
      getOrder: () => {
        n++
        if (n === 1) return new Promise<JupiterOrder>((resolve) => (release = resolve))
        return Promise.resolve(orderOf(rawSolUsdc, 2_000_000))
      },
    })
    const first = h.controller.requestQuote(REQ)
    await h.controller.requestQuote({ ...REQ, amountBase: 1_000_000n })
    release(orderOf(rawSolUsdc, 1))
    await first
    expect(h.controller.getState().review?.quoteReceivedAtMs).toBe(2_000_000)
  })

  it('reset returns to idle and drops the quote', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    h.controller.reset()
    expect(h.controller.getState()).toMatchObject({ review: null, status: 'idle' })
    expect(await h.controller.confirmAndSign()).toBe('ignored')
  })
})
