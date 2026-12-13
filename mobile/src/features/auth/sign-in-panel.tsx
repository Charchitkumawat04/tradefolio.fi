import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { View } from 'react-native'

import { useActiveSession } from '@/features/auth/active-session'
import { SIGN_IN_COPY } from '@/features/auth/sign-in-copy'
import { signOutNotice } from '@/features/auth/sign-out-notice'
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
import { Button, Icon, Notice, Section } from '@/ui/primitives'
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
export function SignInPanel({
  why,
  flow,
  explainOnly,
  hideSignOutNotice,
}: {
  why: string
  flow?: SignInFlow
  explainOnly?: boolean
  /** The caller shows <SignOutNotices /> itself (Profile does, so it also shows with no wallet connected). */
  hideSignOutNotice?: boolean
}) {
  const { signedIn } = useSignedIn()
  const own = useSignInFlow()
  const { connectError, connecting, hasAccount, signIn, connect } = flow ?? own

  if (signedIn) return null

  const err = signIn.error
  const declined = !!err && isSignInDecline(err)

  return (
    <Section>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <Icon name={SIGN_IN_COPY.icon} size={20} tone={color.ink} />
        <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
          {SIGN_IN_COPY.title}
        </T>
      </View>
      <T variant="meta">{why}</T>
      <T variant="meta">{`${SIGN_IN_COPY.how} ${SIGN_IN_COPY.noFunds}`}</T>
      {explainOnly ? null : hasAccount ? (
        <Button
          icon={SIGN_IN_COPY.icon}
          label={SIGN_IN_COPY.button}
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
      {hideSignOutNotice ? null : <SignOutNotices />}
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
    </Section>
  )
}

/**
 * What happened to the session after the last sign-out, when the server revoke or the secure delete did not complete.
 * It does not depend on a wallet being connected, so it still shows after the session (and the Sign out row) is gone.
 */
export function SignOutNotices() {
  const localOnly = useSignedOutLocallyOnly()
  const clearFailed = useSignOutClearFailed()
  const n = signOutNotice({ clearFailed, localOnly })
  return n ? <Notice body={n.body} icon={n.icon} title={n.title} tone={n.tone} /> : null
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
      <Button label="Sign out" loading={signOut.isPending} onPress={() => signOut.mutate()} variant="secondary" />
    </View>
  )
}
