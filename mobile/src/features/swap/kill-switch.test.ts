// Kill switch (T-A5-05 step 1). With EXPO_PUBLIC_SWAP_ENABLED off, nothing can request an order, ask the wallet to
// sign or call /execute. All network and wallet functions are mocks that record calls; none is a real call.

import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { Transaction } from '@solana/kit'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createSwapController, MAINNET_CLUSTER_ID } from './controller'
import { SWAP_ERROR_MESSAGE } from './errors'
import { isSwapEnabled, SWAP_DISABLED_NOTICE } from './flags'
import { createJupiterClient } from './jupiter'
import { memoryPendingStore } from './pending'
import { createSwapRuntime } from './runtime'
import { SOL_MINT, USDC_MINT } from './tokens'
import { fakeSign, orderOf, rawSolUsdc, WALLET } from './test-utils'

const OFF_VALUES = [undefined, '', 'false', '0', '1', 'TRUE', 'True', ' true', 'true ', 'yes', 'on']

afterEach(() => {
  vi.unstubAllEnvs()
})

function setFlag(value: string | undefined) {
  vi.stubEnv('EXPO_PUBLIC_SWAP_ENABLED', value as string)
}

describe('flag parsing: default off, only the exact string "true" enables', () => {
  it.each(OFF_VALUES)('%j is off', (value) => {
    setFlag(value)
    expect(isSwapEnabled()).toBe(false)
  })

  it('"true" is on', () => {
    setFlag('true')
    expect(isSwapEnabled()).toBe(true)
  })

  it('the notice text is the one in the task packet', () => {
    expect(SWAP_DISABLED_NOTICE).toBe('In-app swap is in security review. Coming soon.')
    expect(SWAP_ERROR_MESSAGE.SWAP_DISABLED).toBe(SWAP_DISABLED_NOTICE)
  })

  it('no repo env file turns swap on (the default build is off)', () => {
    const root = path.resolve(__dirname, '../../..')
    for (const name of ['.env', '.env.local', '.env.production', 'eas.json', 'app.json']) {
      let text = ''
      try {
        text = readFileSync(path.join(root, name), 'utf8')
      } catch {
        continue
      }
      expect(text).not.toMatch(/EXPO_PUBLIC_SWAP_ENABLED\s*[=:]\s*"?true/)
    }
  })
})

describe('with the flag off nothing reaches Jupiter or the wallet', () => {
  it.each(OFF_VALUES)('getOrder and execute throw SWAP_DISABLED before any fetch (flag %j)', async (value) => {
    setFlag(value)
    const fetchImpl = vi.fn()
    const client = createJupiterClient({ fetchImpl: fetchImpl as never, sleep: () => Promise.resolve() })
    await expect(
      client.getOrder({ amount: 1_000_000n, inputMint: SOL_MINT, outputMint: USDC_MINT, taker: WALLET }),
    ).rejects.toMatchObject({ code: 'SWAP_DISABLED' })
    await expect(
      client.execute({ expectedSignature: 'sig', requestId: 'r', signedTransaction: 'AAAA' }),
    ).rejects.toMatchObject({ code: 'SWAP_DISABLED' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('the controller never calls getOrder, signTransactions, execute or a mainnet read', async () => {
    setFlag(undefined)
    const getOrder = vi.fn(async () => orderOf(rawSolUsdc, 0))
    const execute = vi.fn()
    const sign = vi.fn(async (tx: Transaction) => fakeSign(tx))
    const chain = { getLookupTables: vi.fn(), getSignatureStatus: vi.fn(), isBlockhashValid: vi.fn() }
    const c = createSwapController({
      chain,
      getContext: () => ({ balances: { SOL: 2_000_000_000n, USDC: 0n }, signal: null, usdPerSol: null }),
      getWallet: () => ({ address: WALLET, clusterId: MAINNET_CLUSTER_ID }),
      jupiter: { execute: execute as never, getOrder: getOrder as never },
      now: () => 0,
      pendingStore: memoryPendingStore(),
      signTransactions: sign as never,
    })
    await c.requestQuote({ amountBase: 1_000_000n, input: 'SOL', output: 'USDC' })
    expect(c.getState().status).toBe('error')
    expect(c.getState().error?.code).toBe('SWAP_DISABLED')
    expect(await c.confirmAndSign()).toBe('ignored')
    await c.retryQuote()
    expect(getOrder).not.toHaveBeenCalled()
    expect(sign).not.toHaveBeenCalled()
    expect(execute).not.toHaveBeenCalled()
    for (const f of Object.values(chain)) expect(f).not.toHaveBeenCalled()
  })

  it('the runtime wallet bridge rejects without touching the wallet', async () => {
    setFlag(undefined)
    const { controller, setLive } = createSwapRuntime()
    const walletSign = vi.fn()
    setLive({
      balances: { SOL: 2_000_000_000n, USDC: 0n },
      clusterId: MAINNET_CLUSTER_ID,
      owner: WALLET,
      signal: null,
      signTransactions: walletSign as never,
      usdPerSol: null,
    })
    await controller.requestQuote({ amountBase: 1_000_000n, input: 'SOL', output: 'USDC' })
    expect(controller.getState().error?.code).toBe('SWAP_DISABLED')
    expect(walletSign).not.toHaveBeenCalled()
  })
})

describe('UI entry points are gated (source check; no React Native runtime in unit tests)', () => {
  const read = (rel: string) => readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

  it('the swap screen mounts the live screen only when the flag is on', () => {
    const src = read('swap/swap-screen.tsx')
    expect(src).toMatch(/return isSwapEnabled\(\) \? <LiveSwapScreen \/> : <SwapDisabledScreen \/>/)
    // The live screen (which owns useSwap) is not exported, so no other route can mount it.
    expect(src).not.toMatch(/export function LiveSwapScreen/)
  })

  it('the Swap CTA returns the notice before any button when the flag is off', () => {
    const src = read('signals/signal-card.tsx')
    const entry = src.slice(src.indexOf('export function SwapEntry'))
    const gate = entry.indexOf('if (!isSwapEnabled())')
    const button = entry.indexOf('<Button')
    expect(gate).toBeGreaterThan(0)
    expect(button).toBeGreaterThan(gate)
    expect(entry.slice(gate, button)).toContain('SWAP_DISABLED_NOTICE')
  })
})
