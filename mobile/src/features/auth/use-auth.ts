import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useSyncExternalStore } from 'react'

import { api } from '@/features/data/api'
import { isWalletDecline } from '@/features/wallet/util/wallet-error-text'

import { plainSignInError } from './plain-sign-in-error'
import { signInAndCommit, signOutSession } from './session-actions'
import { sessionStore } from './session-store'
import { SignInError } from './sign-in'

// True after a sign-out the server did not confirm, until the next sign-in. Module-level because the screen that
// started the sign-out is replaced by the signed-out view as soon as the session goes.
let localOnly = false
const localOnlyListeners = new Set<() => void>()
function setLocalOnly(v: boolean) {
  if (localOnly === v) return
  localOnly = v
  localOnlyListeners.forEach((l) => l())
}
/** "You are signed out on this device, but the server could not confirm it ended the session." */
export function useSignedOutLocallyOnly(): boolean {
  return useSyncExternalStore(
    (l) => {
      localOnlyListeners.add(l)
      return () => localOnlyListeners.delete(l)
    },
    () => localOnly,
  )
}

export function useSignIn() {
  const wallet = useMobileWallet()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const account = wallet.account
      if (!account) throw new SignInError('BAD_CHALLENGE', 'Connect your wallet first.')
      setLocalOnly(false)
      // The session is committed only if the wallet and the sign-in state are unchanged when the signature returns.
      const session = await signInAndCommit(
        sessionStore,
        {
          address: account.address.toString(),
          challenge: api.authChallenge,
          signMessage: (bytes) => wallet.signMessages(bytes),
          verify: api.authVerify,
        },
        (token) => api.revokeSession(token),
      )
      void qc.invalidateQueries({ queryKey: ['paper'] })
      return session
    },
  })
}

export function useSignOut() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      // Off on this device first; the server is asked to revoke exactly the token that was signed in.
      const result = await signOutSession(sessionStore, (token) => api.revokeSession(token))
      qc.removeQueries({ queryKey: ['paper'] })
      setLocalOnly(!result.revoked)
      return result
    },
  })
}

export { isWalletDecline, plainSignInError }
