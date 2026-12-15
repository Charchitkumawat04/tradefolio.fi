import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { color, radius } from '@/theme/tokens'
import { CoinMark } from '@/ui/coin'
import { Button, Divider, Icon, Notice, Screen, Section, Segmented } from '@/ui/primitives'
import { T } from '@/ui/text'

// Futures, view-only (ADR 0004 §1, P1). Design only: the read-only data source is chosen in T-A5-04.
// No order entry, no leverage controls, no close buttons. The "example" row is a labelled fixture.
export function FuturesScreen() {
  const wallet = useMobileWallet()
  const [preview, setPreview] = useState<'empty' | 'example'>('empty')

  return (
    <Screen
      header={
        <View style={{ gap: 14 }}>
          <T variant="meta">View only</T>
          <T variant="body">
            Open perpetual positions held by your connected wallet, shown read-only. You cannot trade futures or use leverage in
            tradefolio.fi.
          </T>
        </View>
      }
    >
      {!wallet.account ? (
        <Notice
          action={<Button icon="wallet" label="Go to Profile" onPress={() => router.back()} variant="secondary" />}
          body="Connect a wallet in Profile to look up its open positions."
          icon="wallet"
          title="No wallet connected"
        />
      ) : null}

      <View style={{ gap: 8 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
          <T variant="meta">Preview state</T>
          <T variant="meta">Fixture</T>
        </View>
        <Segmented
          accessibilityLabel="Preview state"
          onChange={setPreview}
          options={[
            { key: 'empty', label: 'No positions' },
            { key: 'example', label: 'Example position' },
          ]}
          value={preview}
        />
      </View>

      {preview === 'empty' ? (
        <Section style={{ alignItems: 'center', gap: 12, paddingVertical: 30 }}>
          <View style={{ alignItems: 'center', backgroundColor: color.paperSunk, borderRadius: radius.sm, height: 48, justifyContent: 'center', width: 48 }}>
            <Icon name="layers" size={22} tone={color.ink} />
          </View>
          <T style={{ textAlign: 'center' }} variant="bodyStrong">
            No open futures positions found for this wallet
          </T>
          <T style={{ textAlign: 'center' }} variant="meta">
            Design preview: the read-only lookup is not connected yet, so nothing was checked. Positions opened in other apps will appear here once it is.
          </T>
        </Section>
      ) : (
        <Section>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <CoinMark asset="SOL" size={36} />
            <View style={{ flex: 1 }}>
              <T variant="bodyStrong">SOL-PERP · Long</T>
              <T variant="meta">Example layout, placeholder values</T>
            </View>
            <T variant="meta">Fixture</T>
          </View>
          <Divider />
          <Field k="Size" v="1.00 SOL" />
          <Field k="Entry price" v="$100.00" />
          <Field k="Mark price" v="$101.00" />
          <Field k="Liquidation price" tone={color.down} v="$80.00" />
          <Field k="Unrealised P&L" v="+$1.00" />
          <Field k="Leverage" v="2×" />
          <Divider />
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
            <Icon name="eye" size={14} tone={color.muted} />
            <T variant="meta">Read-only. Manage this position in the app where you opened it.</T>
          </View>
        </Section>
      )}
    </Screen>
  )
}

function Field({ k, v, tone = color.ink }: { k: string; v: string; tone?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <T variant="meta">{k}</T>
      <T tone={tone} variant="meta">
        {v}
      </T>
    </View>
  )
}
