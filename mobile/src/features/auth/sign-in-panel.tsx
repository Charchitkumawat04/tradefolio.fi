import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { View } from 'react-native'

import { useActiveSession } from '@/features/auth/active-session'
import {
  isSignInDecline,
  plainSignInError,
  useSignedOutLocallyOnly,
  useSignIn,
  useSignOut,
  useSignOutClearFailed,
} from '@/features/auth/use-auth'
import { plainWalletError } from '@/features/wallet/util/wallet-error-text'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { color } from '@/theme/tokens'
import { Button, Card, Icon, Notice } from '@/ui/primitives'
import { T } from '@/ui/text'

/**
 * `session` is the session of the wallet that is connected now (or the saved one when no wallet is connected). A session
 * that belongs to another wallet is never reported, not even for one render (see active-session.ts).
 */
export function useSignedIn() {
  const wallet = useMobileWallet()
  const session = useActiveSession()
  return { session, signedIn: !!session, wallet }
}

/**
 * The Sign in with Solana flow as one action: connect the wallet if it is not connected, otherwise sign in. Used by
 * the panel below and by the signal screen's sticky paper-trade bar, so both start the same flow and show the same
 * errors. Signing a message moves no funds and approves no transaction.
 */
export function useSignInFlow() {
  const { wallet } = useSignedIn()
  const signIn = useSignIn()
  const [connectError, setConnectError] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)

  async function connect() {
    setConnectError(null)
    setConnecting(true)
    try {
      await wallet.connect()
    } catch (e) {
      setConnectError(plainWalletError(e))
    } finally {
      setConnecting(false)
    }
  }

  return {
    connect,
    connectError,
    connecting,
    hasAccount: !!wallet.account,
    signIn,
    /** Connect first when no wallet is connected; once one is, sign in. */
    start: () => (wallet.account ? signIn.mutate() : void connect()),
  }
}
export type SignInFlow = ReturnType<typeof useSignInFlow>

/**
 * Connect, then sign in with Solana. Signing a message moves no funds and approves no transaction; the text says so.
 * Shows nothing while signed in (use <SessionRow> for sign-out). With `flow` and `explainOnly`, the button is left to the
 * caller (the sticky bar) and the panel only explains and reports errors.
 */
export function SignInPanel({ why, flow, explainOnly }: { why: string; flow?: SignInFlow; explainOnly?: boolean }) {
  const { signedIn } = useSignedIn()
  const own = useSignInFlow()
  const { connectError, connecting, hasAccount, signIn, connect } = flow ?? own
  const localOnly = useSignedOutLocallyOnly()
  const clearFailed = useSignOutClearFailed()

  if (signedIn) return null

  const err = signIn.error
  const declined = !!err && isSignInDecline(err)

  return (
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <Icon name="wallet" size={20} tone={color.brand} />
        <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
          Sign in with Solana
        </T>
      </View>
      <T variant="small">{why}</T>
      <T variant="small">
        Signing a message proves the wallet is yours. It moves no funds and approves no transaction, and tradefolio.fi
        never asks for a seed phrase.
      </T>
      {explainOnly ? null : hasAccount ? (
        <Button
          icon="pen-line"
          label="Sign in with Solana"
          loading={signIn.isPending}
          onPress={() => signIn.mutate()}
          variant="primary"
        />
      ) : (
        <Button
          icon="wallet"
          label="Connect wallet"
          loading={connecting}
          onPress={() => void connect()}
          variant="primary"
        />
      )}
      {clearFailed ? (
        <Notice
          body={
            localOnly
              ? 'The app is signed out, but the saved sign-in could not be deleted from this device and the server could not confirm it ended the session. It will stop working by itself within 24 hours. Restart the app and sign out again.'
              : 'The app is signed out and the server ended the session, but the saved copy could not be deleted from this device. It cannot be used again. Restart the app and sign out again to remove it.'
          }
          icon="circle-alert"
          title="Could not clear the session on this device"
          tone="warning"
        />
      ) : localOnly ? (
        <Notice
          body="You are signed out on this device. The server could not confirm it ended the session, so it will stop working by itself within 24 hours."
          icon="info"
          title="Signed out on this device only"
        />
      ) : null}
      {connectError ? (
        <Notice body={connectError} icon="circle-alert" title="Wallet not connected" tone="warning" />
      ) : null}
      {err ? (
        <Notice
          body={plainSignInError(err)}
          icon={declined ? 'info' : 'circle-alert'}
          title={declined ? 'Sign-in cancelled' : 'Could not sign in'}
          tone={declined ? 'neutral' : 'warning'}
        />
      ) : null}
    </Card>
  )
}

/** Shown while signed in: who, and a Sign out button that revokes the session on the server. */
export function SessionRow() {
  const { session } = useSignedIn()
  const signOut = useSignOut()
  if (!session) return null
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">Signed in</T>
        <T variant="mono">{ellipsify(session.address, 5)}</T>
      </View>
      <Button label="Sign out" loading={signOut.isPending} onPress={() => signOut.mutate()} variant="light" />
    </View>
  )
}
