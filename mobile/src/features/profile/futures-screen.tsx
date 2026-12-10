import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { BackButton } from '@/features/discover/market-screen'
import { color, radius } from '@/theme/tokens'
import { CoinMark } from '@/ui/coin'
import { Button, Card, Divider, Icon, Notice, Screen, Segmented, Tag } from '@/ui/primitives'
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
          <BackButton />
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' }}>
            <T accessibilityRole="header" variant="display">
              Futures
            </T>
            <Tag label="View only" tone="grey" />
          </View>
          <T variant="body">
            Open perpetual positions held by your connected wallet, shown read-only. You cannot trade futures or use leverage in
            tradefolio.fi.
          </T>
        </View>
      }
    >
      {!wallet.account ? (
        <Notice
          action={<Button icon="wallet" label="Go to Profile" onPress={() => router.back()} variant="light" />}
          body="Connect a wallet in Profile to look up its open positions."
          icon="wallet"
          title="No wallet connected"
        />
      ) : null}

      <View style={{ gap: 8 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
          <T variant="micro">Preview state</T>
          <Tag label="Fixture" />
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
        <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 30 }} tone="tint">
          <View style={{ alignItems: 'center', backgroundColor: color.mint100, borderRadius: radius.tile, height: 48, justifyContent: 'center', width: 48 }}>
            <Icon name="layers" size={22} tone={color.brand} />
          </View>
          <T style={{ textAlign: 'center' }} variant="cardTitle">
            No open futures positions found for this wallet
          </T>
          <T style={{ textAlign: 'center' }} variant="small">
            Design preview: the read-only lookup is not connected yet, so nothing was checked. Positions opened in other apps will appear here once it is.
          </T>
        </Card>
      ) : (
        <Card dashed>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <CoinMark asset="SOL" size={36} />
            <View style={{ flex: 1 }}>
              <T variant="cardTitle">SOL-PERP · Long</T>
              <T variant="small">Example layout, placeholder values</T>
            </View>
            <Tag label="Fixture" />
          </View>
          <Divider />
          <Field k="Size" v="1.00 SOL" />
          <Field k="Entry price" v="$100.00" />
          <Field k="Mark price" v="$101.00" />
          <Field k="Liquidation price" tone={color.coralInk} v="$80.00" />
          <Field k="Unrealised P&L" v="+$1.00" />
          <Field k="Leverage" v="2×" />
          <Divider />
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
            <Icon name="eye" size={14} tone={color.inkMuted} />
            <T variant="micro">Read-only. Manage this position in the app where you opened it.</T>
          </View>
        </Card>
      )}
    </Screen>
  )
}

function Field({ k, v, tone = color.ink }: { k: string; v: string; tone?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <T variant="small">{k}</T>
      <T tone={tone} variant="small">
        {v}
      </T>
    </View>
  )
}
