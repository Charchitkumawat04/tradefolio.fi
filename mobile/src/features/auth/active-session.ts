import { useMobileWallet } from '@wallet-ui/react-native-kit'

import { useSession } from './session-store'
import type { StoredSession } from './session-core'

/**
 * The session for the wallet that is connected now. If a different wallet is connected this is null even for the render
 * before the session boundary (session-boundary.tsx) has dropped the old session, so no screen ever reads or queries as
 * the previous wallet. With no wallet connected the saved session is the identity.
 */
export function useActiveSession(): StoredSession | null {
  const wallet = useMobileWallet()
  const session = useSession()
  const address = wallet.account?.address.toString()
  return session && (!address || session.address === address) ? session : null
}
