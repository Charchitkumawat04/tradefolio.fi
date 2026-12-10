// Swap state machine with every side effect mocked: the wallet, Jupiter, mainnet reads, persistence and the clock.
// Nothing here signs with a real wallet, calls /execute or moves funds. Signatures are fixed bytes (fakeSign) accepted
// by an injected verifier, except in the test that runs the real Ed25519 verifier and expects it to reject them.

import { getBase64Encoder, getTransactionDecoder, type Transaction } from '@solana/kit'
import { describe, expect, it, vi } from 'vitest'

import { fixtures } from './__fixtures__'
import type { ChainReader } from './chain'
import {
  createSwapController,
  EXPLORER_TX_URL,
  MAINNET_CLUSTER_ID,
  type QuoteRequest,
  type SwapStatus,
} from './controller'
import type { ExecuteOutcome, JupiterOrder } from './jupiter'
import { memoryPendingStore, type PendingStore } from './pending'
import type { Balances } from './review'
import { signatureToBase58, verifyWalletSignature } from './signature'
import { enableSwapFlagForTests, fakeSign, orderOf, rawSolUsdc, recordedTables, WALLET } from './test-utils'

enableSwapFlagForTests()

const REQ: QuoteRequest = { amountBase: 1_000_000n, input: 'SOL', output: 'USDC' }
const BAL: Balances = { SOL: 2_000_000_000n, USDC: 5_000_000n }
// fakeSign puts 64 bytes of 7 in the wallet slot; the local transaction id is their base58.
const LOCAL_SIG = signatureToBase58(new Uint8Array(64).fill(7))

const mwaDecline = () =>
  Object.assign(new Error('User declined to authorize transactions'), {
    code: -3,
    name: 'SolanaMobileWalletAdapterProtocolError',
  })

type ExecParams = { signedTransaction: string; requestId: string; expectedSignature: string }
type Status = Awaited<ReturnType<ChainReader['getSignatureStatus']>>

function harness(
  opts: Partial<{
    wallet: { address: string | null; clusterId: string | null }
    balances: Balances
    contexts: Balances[]
    usdPerSol: number | null
    rawOrder: Record<string, unknown>
    sign: (tx: Transaction) => Promise<Transaction>
    execute: (p: ExecParams) => Promise<ExecuteOutcome>
    getOrder: () => Promise<JupiterOrder>
    blockhashValid: () => Promise<boolean>
    status: () => Promise<Status>
    store: PendingStore & { isCorrupt?: () => boolean }
    realSignatureCheck: boolean
  }> = {},
) {
  const clock = { now: 1_000_000 }
  const wallet = opts.wallet ?? { address: WALLET, clusterId: MAINNET_CLUSTER_ID }
  const store = opts.store ?? memoryPendingStore()
  const getOrder = vi.fn(opts.getOrder ?? (async () => orderOf(opts.rawOrder ?? rawSolUsdc, clock.now)))
  const execute = vi.fn(
    opts.execute ??
      (async (p: ExecParams): Promise<ExecuteOutcome> => ({ signature: p.expectedSignature, status: 'confirmed' })),
  )
  const sign = vi.fn(opts.sign ?? (async (tx: Transaction) => fakeSign(tx)))
  const chain = {
    getLookupTables: vi.fn(recordedTables),
    getSignatureStatus: vi.fn(opts.status ?? (async (): Promise<Status> => null)),
    isBlockhashValid: vi.fn(opts.blockhashValid ?? (async () => true)),
  }
  const contexts = [...(opts.contexts ?? [])]
  const controller = createSwapController({
    chain,
    getContext: () => ({
      balances: contexts.length ? contexts.shift()! : (opts.balances ?? BAL),
      signal: null,
      usdPerSol: opts.usdPerSol === undefined ? 60 : opts.usdPerSol,
    }),
    getWallet: () => wallet,
    jupiter: { execute: execute as never, getOrder: getOrder as never },
    now: () => clock.now,
    pendingStore: store,
    signTransactions: sign as never,
    verifySignature: opts.realSignatureCheck ? verifyWalletSignature : async () => true,
  })
  const seen: SwapStatus[] = []
  controller.subscribe(() => {
    const s = controller.getState().status
    if (seen[seen.length - 1] !== s) seen.push(s)
  })
  return { chain, clock, controller, execute, getOrder, seen, sign, store, wallet }
}

describe('happy path (mocked wallet and Jupiter; no real swap)', () => {
  it('quoting → review → awaiting-wallet → executing → success, keyed by the locally derived signature', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().status).toBe('review')
    expect(await h.controller.confirmAndSign()).toBe('done')
    expect(h.seen).toEqual(['quoting', 'review', 'awaiting-wallet', 'executing', 'success'])
    expect(h.controller.getState().success).toEqual({
      explorerUrl: `${EXPLORER_TX_URL}${LOCAL_SIG}`,
      minimumReceived: { base: 59_541n, symbol: 'USDC' },
      paid: { base: 1_000_000n, symbol: 'SOL' },
      signature: LOCAL_SIG,
      source: 'execute',
    })
    expect(h.store.load()).toBeNull()
  })

  it('signs once, persists the pending identity BEFORE /execute, and executes once with the signed wire bytes', async () => {
    let persistedAtExecute: string | undefined
    const h = harness({
      execute: async (p) => {
        persistedAtExecute = h.store.load()?.signature
        return { signature: p.expectedSignature, status: 'confirmed' }
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.sign).toHaveBeenCalledTimes(1)
    expect(h.execute).toHaveBeenCalledTimes(1)
    expect(persistedAtExecute).toBe(LOCAL_SIG)
    const call = h.execute.mock.calls[0]![0]
    expect(call.requestId).toBe(String(rawSolUsdc.requestId))
    expect(call.expectedSignature).toBe(LOCAL_SIG)
    const wire = getTransactionDecoder().decode(getBase64Encoder().encode(call.signedTransaction))
    expect(wire.signatures[WALLET as never]).not.toBeNull()
  })

  it('checks the blockhash on mainnet after the wallet returns', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.chain.isBlockhashValid).toHaveBeenCalledTimes(1)
    expect(h.chain.getLookupTables).toHaveBeenCalledTimes(1)
  })

  it('passes a manual slippage through to the quote and the intent, and shows it as manual', async () => {
    const h = harness()
    await h.controller.requestQuote({ ...REQ, slippageBps: 50 })
    expect((h.getOrder.mock.calls[0] as unknown as [{ slippageBps: number }])[0].slippageBps).toBe(50)
    expect(h.controller.getState().review?.slippage.mode).toBe('manual')
    const tight = harness()
    await tight.controller.requestQuote({ ...REQ, slippageBps: 10 }) // the recorded order carries 23 bps
    expect(tight.controller.getState().error?.message).toMatch(/Code: SLIPPAGE\.$/)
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
    const poor = harness({ balances: { SOL: 5_000_000n, USDC: 0n } })
    await poor.controller.requestQuote(REQ)
    expect(poor.controller.getState().error?.code).toBe('INSUFFICIENT_SOL_FEES')
    expect(poor.getOrder).not.toHaveBeenCalled()
  })

  it('SW-02: balances not loaded yet → no quote (was: quoted against an unknown balance)', async () => {
    const h = harness({ balances: { SOL: null, USDC: null } })
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().error?.code).toBe('BALANCE_UNAVAILABLE')
    expect(h.getOrder).not.toHaveBeenCalled()
  })

  it('refuses an order whose transaction fails the safety checks, with a reason code, and never reaches review', async () => {
    const h = harness({ rawOrder: fixtures.orderSolUsdc as unknown as Record<string, unknown> }) // recorded dflow order
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState()).toMatchObject({ error: { code: 'VERIFY_FAILED' }, review: null, status: 'error' })
    expect(h.controller.getState().error?.message).toMatch(/Code: ROUTER\.$/)
    await h.controller.confirmAndSign()
    expect(h.sign).not.toHaveBeenCalled()
  })
})

describe('SW-02: the decoded spend is checked against fresh balances after verification', () => {
  it('a balance that dropped while quoting stops the review', async () => {
    const h = harness({ contexts: [BAL, { SOL: 1_500_000n, USDC: 0n }] })
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().error?.code).toBe('INSUFFICIENT_SOL_FEES')
    expect(h.controller.getState().review).toBeNull()
  })
})

describe('SW-03: price bound', () => {
  it('a minimum far below the independent price, or no independent price, blocks signing', async () => {
    for (const usdPerSol of [100, null]) {
      const h = harness({ usdPerSol })
      await h.controller.requestQuote(REQ)
      expect(h.controller.getState().review?.canSwap).toBe(false)
      await h.controller.confirmAndSign()
      expect(h.controller.getState().error?.code).toBe(usdPerSol ? 'PRICE_BOUND_FAILED' : 'PRICE_BOUND_UNAVAILABLE')
      expect(h.sign).not.toHaveBeenCalled()
    }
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
    expect(h.controller.getState().status).toBe('review')
  })

  it('a quote of exactly 30 s is still signed', async () => {
    const h = harness()
    await h.controller.requestQuote(REQ)
    h.clock.now += 30_000
    expect(await h.controller.confirmAndSign()).toBe('done')
    expect(h.sign).toHaveBeenCalledTimes(1)
  })
})

describe('price impact', () => {
  it('above 5%: shown, but signing is refused and the wallet is never opened', async () => {
    const h = harness({ rawOrder: { ...rawSolUsdc, priceImpact: -6.2 } })
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().review).toMatchObject({ canSwap: false, impact: 'block' })
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.code).toBe('PRICE_IMPACT_BLOCKED')
    expect(h.sign).not.toHaveBeenCalled()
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
    expect(h.store.load()).toBeNull()
    expect(await h.controller.confirmAndSign()).toBe('ignored')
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

describe('SW-05: what the wallet returns, and when, is checked before anything is sent', () => {
  const expectNothingSent = (h: ReturnType<typeof harness>) => {
    expect(h.execute).not.toHaveBeenCalled()
    expect(h.store.load()).toBeNull()
  }

  it('a different message than the one verified', async () => {
    const h = harness({
      sign: async (tx) => {
        const messageBytes = new Uint8Array(tx.messageBytes)
        messageBytes[messageBytes.length - 1] = (messageBytes[messageBytes.length - 1]! + 1) & 0xff
        return { messageBytes, signatures: { [WALLET]: new Uint8Array(64).fill(7) } } as never
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.message).toMatch(/Code: SIGNED_MISMATCH\.$/)
    expectNothingSent(h)
  })

  it('no signature', async () => {
    const h = harness({
      sign: async (tx) => ({ messageBytes: tx.messageBytes, signatures: { [WALLET]: null } }) as never,
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.code).toBe('VERIFY_FAILED')
    expectNothingSent(h)
  })

  it('a filled signature slot that is not a valid Ed25519 signature of the message (real verifier)', async () => {
    const h = harness({ realSignatureCheck: true })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.message).toMatch(/Code: SIG_INVALID\.$/)
    expectNothingSent(h)
  })

  it('reset while the wallet is open: the late signature is dropped, nothing is sent', async () => {
    let finish: () => void = () => undefined
    const h = harness({
      sign: (tx) => new Promise<Transaction>((resolve) => (finish = () => resolve(fakeSign(tx)))),
    })
    await h.controller.requestQuote(REQ)
    const pending = h.controller.confirmAndSign()
    await vi.waitFor(() => expect(h.sign).toHaveBeenCalled())
    h.controller.reset()
    finish()
    expect(await pending).toBe('ignored')
    expect(h.controller.getState().status).toBe('idle')
    expectNothingSent(h)
  })

  it('wallet or cluster changes while the wallet is open (invalidate): discarded', async () => {
    let finish: () => void = () => undefined
    const h = harness({
      sign: (tx) => new Promise<Transaction>((resolve) => (finish = () => resolve(fakeSign(tx)))),
    })
    await h.controller.requestQuote(REQ)
    const pending = h.controller.confirmAndSign()
    await vi.waitFor(() => expect(h.sign).toHaveBeenCalled())
    h.controller.invalidate()
    expect(h.controller.getState().error?.code).toBe('SIGNED_DISCARDED')
    finish()
    expect(await pending).toBe('ignored')
    expectNothingSent(h)
  })

  it.each([
    ['the quote ages past 30 s', (h: ReturnType<typeof harness>) => void (h.clock.now += 30_001)],
    [
      'the wallet address changes',
      (h: ReturnType<typeof harness>) => void (h.wallet.address = 'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjT'),
    ],
    ['the app cluster changes', (h: ReturnType<typeof harness>) => void (h.wallet.clusterId = 'solana:devnet')],
    ['the kill switch turns off', () => void vi.stubEnv('EXPO_PUBLIC_SWAP_ENABLED', 'false')],
  ])('%s while the wallet is open: discarded', async (_name, mutate) => {
    const box: { h?: ReturnType<typeof harness> } = {}
    const h = harness({
      sign: async (tx) => {
        mutate(box.h!)
        return fakeSign(tx)
      },
    })
    box.h = h
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error?.code).toBe('SIGNED_DISCARDED')
    expectNothingSent(h)
    vi.stubEnv('EXPO_PUBLIC_SWAP_ENABLED', 'true')
  })

  it('a blockhash that mainnet no longer reports valid, or a failed check: discarded', async () => {
    for (const blockhashValid of [async () => false, async () => Promise.reject(new Error('rpc down'))]) {
      const h = harness({ blockhashValid })
      await h.controller.requestQuote(REQ)
      await h.controller.confirmAndSign()
      expect(h.controller.getState().error?.code).toBe('SIGNED_DISCARDED')
      expectNothingSent(h)
    }
  })
})

describe('SW-04: an unconfirmed /execute stays pending until mainnet settles that exact signature', () => {
  const unconfirmed = async (): Promise<ExecuteOutcome> => ({
    code: -1000,
    hint: 'http 200 Failed',
    status: 'unconfirmed',
  })

  it('Jupiter says "Failed" but the transaction landed: pending, then success from mainnet', async () => {
    let status: Status = null
    const h = harness({ execute: unconfirmed, status: async () => status })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().status).toBe('pending')
    expect(h.controller.getState().pending?.signature).toBe(LOCAL_SIG)
    expect(h.store.load()?.executeHint).toMatch(/-1000/)
    status = { confirmationStatus: 'confirmed', err: null }
    await h.controller.reconcile()
    expect(h.controller.getState().success).toMatchObject({ signature: LOCAL_SIG, source: 'chain' })
    expect(h.store.load()).toBeNull()
    expect(h.execute).toHaveBeenCalledTimes(1)
  })

  it('a network failure on /execute is never retried, and the swap is pending, not failed', async () => {
    const h = harness({
      execute: async () => {
        throw new Error('socket closed')
      },
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().status).toBe('pending')
    await h.controller.reconcile()
    await h.controller.reconcile()
    expect(h.execute).toHaveBeenCalledTimes(1)
  })

  it('landed with an error on mainnet: failed, keeps the signature, clears the record', async () => {
    const h = harness({
      execute: unconfirmed,
      status: async () => ({ confirmationStatus: 'finalized', err: { x: 1 } }),
    })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().error).toMatchObject({ code: 'EXECUTE_FAILED', signature: LOCAL_SIG })
    expect(h.store.load()).toBeNull()
  })

  it('never landed and the blockhash expired: "quote expired", and a new quote is allowed', async () => {
    const h = harness({ blockhashValid: async () => true, execute: unconfirmed })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    expect(h.controller.getState().status).toBe('pending')
    h.chain.isBlockhashValid.mockResolvedValue(false)
    await h.controller.reconcile()
    expect(h.controller.getState().error?.code).toBe('QUOTE_EXPIRED')
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().status).toBe('review')
  })

  it('while pending, no new quote or signature starts', async () => {
    const h = harness({ execute: unconfirmed })
    await h.controller.requestQuote(REQ)
    await h.controller.confirmAndSign()
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().status).toBe('pending')
    expect(h.getOrder).toHaveBeenCalledTimes(1)
    expect(await h.controller.confirmAndSign()).toBe('ignored')
    expect(h.sign).toHaveBeenCalledTimes(1)
  })

  it('survives an app restart: a new controller on the same store shows the pending swap and never resubmits', async () => {
    const store = memoryPendingStore()
    const first = harness({ execute: unconfirmed, store })
    await first.controller.requestQuote(REQ)
    await first.controller.confirmAndSign()
    const second = harness({ store })
    second.controller.reset()
    expect(second.controller.getState()).toMatchObject({ pending: { signature: LOCAL_SIG }, status: 'pending' })
    await second.controller.requestQuote(REQ)
    expect(second.getOrder).not.toHaveBeenCalled()
    expect(second.execute).not.toHaveBeenCalled()
  })

  it('an unreadable pending record blocks new swaps instead of being silently dropped', async () => {
    const h = harness({ store: { ...memoryPendingStore(), isCorrupt: () => true, load: () => null } })
    await h.controller.requestQuote(REQ)
    expect(h.controller.getState().error?.code).toBe('EXECUTE_UNKNOWN')
    expect(h.getOrder).not.toHaveBeenCalled()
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
    h.clock.now = 2_000_000
    const first = h.controller.requestQuote(REQ)
    await h.controller.requestQuote(REQ)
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
