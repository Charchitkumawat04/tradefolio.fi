// Builds the swap controller with the real Jupiter client, wall clock and a mutable view of the latest wallet,
// cluster, balance and price values. The React hook updates those values after each render (use-swap.ts), and the
// controller reads them at call time, so it can be created once. No React imports.

import { SwapError } from './errors'
import { createSwapController, type SwapController } from './controller'
import { isSwapEnabled } from './flags'
import { createJupiterClient } from './jupiter'
import type { Balances, ReviewContext, SignalRef } from './review'
import type { Transaction } from '@solana/kit'

export interface LiveInputs {
  balances: Balances
  clusterId: string | null
  owner: string | null
  signal: SignalRef | null
  signTransactions: ((transaction: Transaction) => Promise<Transaction>) | null
  usdPerSol: number | null
}

export const EMPTY_BALANCES: Balances = { SOL: null, USDC: null }

export function createSwapRuntime(): { controller: SwapController; setLive: (next: LiveInputs) => void } {
  let live: LiveInputs = {
    balances: EMPTY_BALANCES,
    clusterId: null,
    owner: null,
    signal: null,
    signTransactions: null,
    usdPerSol: null,
  }
  const controller = createSwapController({
    getContext: (): ReviewContext => ({ balances: live.balances, signal: live.signal, usdPerSol: live.usdPerSol }),
    getWallet: () => ({ address: live.owner, clusterId: live.clusterId }),
    jupiter: createJupiterClient(),
    now: () => Date.now(),
    signTransactions: (tx) => {
      // Kill switch: the wallet is never asked to sign while swap is off.
      if (!isSwapEnabled()) return Promise.reject(new SwapError('SWAP_DISABLED', 'runtime signTransactions'))
      if (!live.signTransactions) return Promise.reject(new SwapError('NOT_CONNECTED'))
      return live.signTransactions(tx)
    },
  })
  return {
    controller,
    setLive(next) {
      live = next
    },
  }
}
