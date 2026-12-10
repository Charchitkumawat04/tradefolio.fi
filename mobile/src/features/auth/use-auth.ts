import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useSyncExternalStore } from 'react'

import { api } from '@/features/data/api'

import { isSignInDecline, plainSignInError } from './plain-sign-in-error'
import { signInAndCommit, signOutSession } from './session-actions'
import { sessionStore } from './session-store'
import { decodeWalletBytes, SignInError } from './sign-in'
import { waitForForeground } from './wait-for-foreground'

// True after a sign-out the server did not confirm, until the next sign-in. Module-level because the screen that
// started the sign-out is replaced by the signed-out view as soon as the session goes.
let localOnly = false
// True after a sign-out whose saved session could not be deleted from this device's secure storage (review A03).
let clearFailed = false
const localOnlyListeners = new Set<() => void>()
function setSignOutFlags(next: { localOnly: boolean; clearFailed: boolean }) {
  if (localOnly === next.localOnly && clearFailed === next.clearFailed) return
  localOnly = next.localOnly
  clearFailed = next.clearFailed
  localOnlyListeners.forEach((l) => l())
}
function subscribeSignOutFlags(l: () => void) {
  localOnlyListeners.add(l)
  return () => localOnlyListeners.delete(l)
}
/** "You are signed out on this device, but the server could not confirm it ended the session." */
export function useSignedOutLocallyOnly(): boolean {
  return useSyncExternalStore(subscribeSignOutFlags, () => localOnly)
}
/** "Could not clear the session on this device." The app is signed out, but the saved copy is still in secure storage. */
export function useSignOutClearFailed(): boolean {
  return useSyncExternalStore(subscribeSignOutFlags, () => clearFailed)
}

export function useSignIn() {
  const wallet = useMobileWallet()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const account = wallet.account
      if (!account) throw new SignInError('BAD_CHALLENGE', 'Connect your wallet first.')
      setSignOutFlags({ clearFailed: false, localOnly: false })
      // The session is committed only if the wallet and the sign-in state are unchanged when the signature returns.
      const session = await signInAndCommit(
        sessionStore,
        {
          address: account.address.toString(),
          challenge: api.authChallenge,
          // One combined Connect + Sign in sheet (MWA sign_in_payload); the two-step signMessages path below is only
          // used if the wallet cannot do that. Device finding: two sequential prompts are unreliable with Phantom.
          signInWithWallet: async (payload) => {
            const out = await wallet.signIn(payload)
            return {
              address: out.account.address.toString(),
              // The kit hands back the wallet's base64 text as bytes; decode it (see decodeWalletBytes).
              signature: decodeWalletBytes(out.signature),
              signedMessage: decodeWalletBytes(out.signedMessage),
            }
          },
          signMessage: (bytes) => wallet.signMessages(bytes),
          verify: api.authVerify,
          waitForForeground,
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
      setSignOutFlags({ clearFailed: !result.cleared, localOnly: !result.revoked })
      return result
    },
  })
}

export { isSignInDecline, plainSignInError }
