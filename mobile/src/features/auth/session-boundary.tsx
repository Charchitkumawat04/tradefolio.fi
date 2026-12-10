import { useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useEffect } from 'react'
import { AppState } from 'react-native'

import { api } from '@/features/data/api'

import { sessionStore, useSessionReady } from './session-store'

/**
 * The one place that ties the connected wallet to the session (review A02/A03). Mounted once, inside the wallet and
 * query providers:
 * - a different connected address drops the previous wallet's session and wallet-scoped query data at once, and asks the
 *   server to revoke the dropped token (best effort);
 * - coming back to the foreground re-checks expiry, because timers do not run while the app is suspended.
 */
export function SessionBoundary() {
  const wallet = useMobileWallet()
  const qc = useQueryClient()
  const ready = useSessionReady()
  const address = wallet.account?.address.toString() ?? null

  useEffect(() => {
    const dropped = sessionStore.observeWallet(address)
    if (dropped) {
      qc.removeQueries({ queryKey: ['paper'] })
      void api.revokeSession(dropped.token).catch(() => undefined)
    }
    // `ready` re-runs this after the saved session has loaded, so a saved session for another wallet is caught too.
  }, [address, ready, qc])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sessionStore.recheck()
    })
    return () => sub.remove()
  }, [])

  return null
}
