import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { api } from '@/features/data/api'
import { isWalletDecline } from '@/features/wallet/util/wallet-error-text'

import { plainSignInError } from './plain-sign-in-error'
import { sessionStore } from './session-store'
import { SignInError, signInWithSolana } from './sign-in'

export function useSignIn() {
  const wallet = useMobileWallet()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const account = wallet.account
      if (!account) throw new SignInError('BAD_CHALLENGE', 'Connect your wallet first.')
      const session = await signInWithSolana({
        address: account.address.toString(),
        challenge: api.authChallenge,
        signMessage: (bytes) => wallet.signMessages(bytes),
        verify: api.authVerify,
      })
      await sessionStore.save(session)
      void qc.invalidateQueries({ queryKey: ['paper'] })
      return session
    },
  })
}

export function useSignOut() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      // Ask the server to revoke first; whatever happens, the token is forgotten on this device.
      try {
        await api.revokeSession()
      } catch {
        // The session may already be gone (401) or the server unreachable; the local token is dropped regardless.
      } finally {
        await sessionStore.clear()
        qc.removeQueries({ queryKey: ['paper'] })
      }
    },
  })
}

export { isWalletDecline, plainSignInError }
