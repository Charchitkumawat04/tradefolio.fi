import { Account } from '@wallet-ui/react-native-kit'
import { useToast } from 'heroui-native/toast'
import { useState } from 'react'
import { View } from 'react-native'

import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import { DISCONNECT_LABEL, walletDisplayName } from '@/features/wallet/wallet-name'
import { color } from '@/theme/tokens'
import { Button, Icon, Section } from '@/ui/primitives'
import { T } from '@/ui/text'

const WALLET_DISCONNECT_TOAST_ID = 'wallet-disconnect-error'

// The connected wallet (T-DT-05 A-05), built from the app's own primitives instead of the starter template's card: the
// wallet named in plain words, its address, and a labelled Disconnect button at the shared 50 dp button height.
export function WalletFeatureAccount({ account, disconnect }: { account: Account; disconnect: () => Promise<void> }) {
  const name = walletDisplayName(account.label)
  const { toast } = useToast()
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const { data: skrDomain } = useGetPrimarySkrDomain(account.address)
  const { data: isSeekerVerified } = useHasSeekerGenesisToken(account.address)
  const address = skrDomain ? `${skrDomain} · ${ellipsify(account.address)}` : ellipsify(account.address)

  async function handleDisconnect() {
    if (isDisconnecting) {
      return
    }

    setIsDisconnecting(true)
    try {
      toast.hide(WALLET_DISCONNECT_TOAST_ID)
      await disconnect()
    } catch (error) {
      toast.show({
        description: formatError(error),
        id: WALLET_DISCONNECT_TOAST_ID,
        label: 'Could not disconnect wallet',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsDisconnecting(false)
    }
  }

  return (
    <Section>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <Icon name="wallet" size={22} tone={color.ink} />
        <View style={{ flex: 1, gap: 2 }}>
          <T accessibilityRole="header" variant="bodyStrong">
            {name}
          </T>
          <T accessibilityLabel={`Address ${account.address}`} variant="mono">
            {address}
          </T>
        </View>
      </View>
      {isSeekerVerified ? <T variant="meta">Seeker verified</T> : null}
      <Button
        accessibilityHint={`Disconnects ${name} from this app`}
        label={DISCONNECT_LABEL}
        loading={isDisconnecting}
        onPress={() => void handleDisconnect()}
        variant="secondary"
      />
    </Section>
  )
}
