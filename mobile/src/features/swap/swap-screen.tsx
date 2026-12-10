import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native'

import { BackButton } from '@/features/discover/market-screen'
import { GradeBadge } from '@/features/signals/signal-card'
import { FIXTURE_SIGNALS } from '@/features/signals/signal-fixtures'
import { SIGNAL_NOTICE } from '@/features/signals/signal-types'
import { FIXTURE_QUOTE, FIXTURE_TX, type SwapState } from '@/features/swap/swap-fixtures'
import { color, radius } from '@/theme/tokens'
import { CoinMark } from '@/ui/coin'
import { Button, Card, Chip, Divider, Icon, type IconName, Notice, Screen, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

export const SWAP_RISK = 'You are swapping real funds from your wallet. tradefolio.fi does not hold your funds and cannot reverse a swap.'

type Preview = SwapState | 'impact'

const PREVIEWS: { key: Preview; label: string }[] = [
  { key: 'ready', label: 'Ready' },
  { key: 'quoting', label: 'Quoting' },
  { key: 'expired', label: 'Expired' },
  { key: 'wallet', label: 'In wallet' },
  { key: 'declined', label: 'Declined' },
  { key: 'failed', label: 'Failed' },
  { key: 'success', label: 'Success' },
  { key: 'impact', label: 'High impact' },
]

function amt(n: number, d = 2) {
  return n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })
}

// Swap review (ADR 0004 §4). DESIGN ONLY with a fixture quote: the Jupiter client, transaction checks and
// Mobile Wallet Adapter signing are T-A5-03. This screen never builds or sends a transaction.
export function SwapScreen() {
  const { signal: signalId } = useLocalSearchParams<{ signal?: string; market?: string }>()
  const signal = FIXTURE_SIGNALS.find((s) => s.id === signalId)
  const [preview, setPreview] = useState<Preview>('ready')
  const [slip, setSlip] = useState<'auto' | 10 | 50 | 100>('auto')
  const [preset, setPreset] = useState<25 | 50 | 100 | null>(null)

  const q = FIXTURE_QUOTE
  const impact = preview === 'impact' ? 6.2 : q.priceImpactPct
  const impactLevel = impact > 5 ? 'block' : impact > 1 ? 'warn' : 'ok'
  const busy = preview === 'quoting' || preview === 'wallet'

  return (
    <Screen
      header={
        <View style={{ gap: 14 }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <BackButton />
            <View style={{ flex: 1 }}>
              <T variant="small">Spot · Solana mainnet · your wallet</T>
              <T accessibilityRole="header" variant="cardTitle">
                Review swap
              </T>
            </View>
            <Tag label="Fixture quote" />
          </View>
          <Notice
            body="Design preview. No quote is fetched and nothing can be signed from this screen yet."
            icon="info"
            title="Not connected to Jupiter"
            tone="warning"
          />
          <View style={{ gap: 6 }}>
            <T variant="micro">Preview state</T>
            <ScrollView contentContainerStyle={{ gap: 6, paddingRight: 20 }} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, paddingLeft: 20 }}>
              {PREVIEWS.map((p) => (
                <Chip key={p.key} label={p.label} onPress={() => setPreview(p.key)} selected={preview === p.key} />
              ))}
            </ScrollView>
          </View>
        </View>
      }
    >
      {preview === 'success' ? (
        <SuccessPanel />
      ) : (
        <>
          {/* You pay */}
          <View style={{ gap: 6 }}>
            <Card style={{ gap: 10 }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
                <T variant="small">You pay</T>
                <T variant="micro">{`Fixture balance ${amt(q.balance)} ${q.payToken}`}</T>
              </View>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                <T style={{ flex: 1 }} variant="price">
                  {busy && preview === 'quoting' ? '…' : amt(q.payAmount)}
                </T>
                <TokenPill token={q.payToken} />
              </View>
              <T variant="small">{`≈ $${amt(q.payUsd)}`}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="25%" onPress={() => setPreset(25)} selected={preset === 25} />
                <Chip label="50%" onPress={() => setPreset(50)} selected={preset === 50} />
                <Chip accessibilityLabel={`Max, keeps ${q.feeReserve} SOL for network fees`} label="Max" onPress={() => setPreset(100)} selected={preset === 100} />
              </View>
              <T variant="micro">{`Presets use your wallet balance, never the signal. Max keeps ${q.feeReserve} SOL for fees.`}</T>
            </Card>

            <View style={{ alignItems: 'center', marginVertical: -22, zIndex: 2 }}>
              <Pressable
                accessibilityLabel="Swap direction"
                accessibilityRole="button"
                style={{
                  alignItems: 'center',
                  backgroundColor: color.white,
                  borderColor: color.hairlineStrong,
                  borderRadius: 100,
                  borderWidth: 1,
                  height: 44,
                  justifyContent: 'center',
                  width: 44,
                }}
              >
                <Icon name="arrow-down-up" size={18} />
              </Pressable>
            </View>

            {/* You receive */}
            <Card style={{ gap: 10 }} tone="tint">
              <T variant="small">You receive</T>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                <T style={{ flex: 1 }} variant="price">
                  {preview === 'quoting' ? '…' : amt(q.receiveAmount)}
                </T>
                <TokenPill token={q.receiveToken} />
              </View>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
                <Icon name="shield-check" size={14} tone={color.brand} />
                <T tone={color.ink} variant="small">{`Minimum received ${amt(q.minReceived)} ${q.receiveToken} after slippage`}</T>
              </View>
            </Card>
          </View>

          {/* Details */}
          <Card style={{ gap: 0, paddingVertical: 8 }}>
            <Detail
              icon={impactLevel === 'ok' ? 'gauge' : 'triangle-alert'}
              label="Price impact"
              tone={impactLevel === 'block' ? color.coralInk : impactLevel === 'warn' ? color.amberInk : color.ink}
              value={`${impact.toFixed(2)}%`}
            />
            <Divider />
            <Detail icon="route" label="Route via Jupiter" value={q.routeLabel} />
            <Divider />
            <Detail icon="receipt" label="Jupiter fee" value={`$${amt(q.jupiterFeeUsd)}`} />
            <Divider />
            <Detail icon="fuel" label="Network fee (est.)" value={`${q.networkFeeSol} SOL · $${amt(q.networkFeeUsd)}`} />
            <Divider />
            <Detail icon="percent" label="tradefolio.fi fee" value="None" />
            <Divider />
            <View style={{ gap: 8, paddingVertical: 12 }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
                <Icon name="sliders-horizontal" size={16} tone={color.brand} />
                <T style={{ flex: 1 }} tone={color.ink} variant="small">
                  Slippage
                </T>
                <T tone={color.ink} variant="small">
                  {slip === 'auto' ? 'Auto (Jupiter)' : `${(slip / 100).toFixed(1)}%`}
                </T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Chip label="Auto" onPress={() => setSlip('auto')} selected={slip === 'auto'} />
                <Chip label="0.1%" onPress={() => setSlip(10)} selected={slip === 10} />
                <Chip label="0.5%" onPress={() => setSlip(50)} selected={slip === 50} />
                <Chip label="1.0%" onPress={() => setSlip(100)} selected={slip === 100} />
              </View>
              <T variant="micro">Manual slippage is capped at 1%.</T>
            </View>
            <Divider />
            <Detail
              icon="timer"
              label="Quote age"
              tone={preview === 'expired' ? color.amberInk : color.ink}
              value={preview === 'expired' ? '34 s · expired' : `${q.quoteAgeS} s · refreshed before signing after 30 s`}
            />
          </Card>

          {impactLevel !== 'ok' ? (
            <Notice
              body={
                impactLevel === 'block'
                  ? 'This trade would move the price by more than 5%. Swapping is disabled; try a smaller amount.'
                  : 'This trade moves the price by more than 1%. You may receive noticeably less.'
              }
              icon="triangle-alert"
              title={impactLevel === 'block' ? 'Price impact too high' : 'High price impact'}
              tone={impactLevel === 'block' ? 'danger' : 'warning'}
            />
          ) : null}

          {/* Source signal */}
          {signal ? (
            <Card>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
                <T variant="small">From signal</T>
                <Tag label="Fixture" />
              </View>
              <T variant="cardTitle">{`${signal.market_id.split('-')[0]} · ${signal.rule_name}`}</T>
              <GradeBadge grade={signal.evidence_grade ?? 'PENDING'} />
              {signal.evidence_grade === 'NO_EDGE' ? (
                <T tone={color.ink} variant="bodyStrong">
                  This rule showed no edge after costs in testing.
                </T>
              ) : null}
              <T variant="micro">{SIGNAL_NOTICE}</T>
            </Card>
          ) : null}

          <StatePanel preview={preview} />

          <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: 8 }}>
            <Icon name="shield-alert" size={16} tone={color.coralInk} />
            <T style={{ flex: 1 }} tone={color.ink} variant="small">
              {SWAP_RISK}
            </T>
          </View>

          <PrimaryAction blocked={impactLevel === 'block'} preview={preview} />
        </>
      )}
    </Screen>
  )
}

function TokenPill({ token }: { token: 'SOL' | 'USDC' }) {
  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: color.white,
        borderColor: color.hairlineStrong,
        borderRadius: radius.pill,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 8,
        paddingLeft: 6,
        paddingRight: 12,
        paddingVertical: 6,
      }}
    >
      <CoinMark asset={token} size={26} />
      <T variant="bodyStrong">{token}</T>
    </View>
  )
}

function Detail({ icon, label, value, tone = color.ink }: { icon: IconName; label: string; value: string; tone?: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 48, paddingVertical: 8 }}>
      <Icon name={icon} size={16} tone={color.brand} />
      <T style={{ flex: 1 }} tone={color.ink} variant="small">
        {label}
      </T>
      <T style={{ flexShrink: 1, textAlign: 'right' }} tone={tone} variant="small">
        {value}
      </T>
    </View>
  )
}

function StatePanel({ preview }: { preview: Preview }) {
  switch (preview) {
    case 'quoting':
      return <Notice icon="loader" title="Getting a quote from Jupiter…" body="Prices and fees appear when the quote arrives." />
    case 'expired':
      return <Notice icon="timer-reset" title="Quote expired" body="Quotes older than 30 seconds are refreshed before you sign." tone="warning" />
    case 'wallet':
      return (
        <Notice
          body="Approve or reject in your wallet app. tradefolio.fi cannot see or change this step."
          icon="wallet"
          title="Waiting for your wallet…"
        />
      )
    case 'declined':
      return <Notice body="Nothing was signed or sent." icon="circle-x" title="You declined in your wallet" />
    case 'failed':
      return (
        <Notice
          body="The price moved more than your slippage allows, so Jupiter did not complete the swap. Your funds did not move; only a network fee may apply."
          icon="circle-alert"
          title="Swap failed: slippage exceeded"
          tone="danger"
        />
      )
    default:
      return null
  }
}

function PrimaryAction({ preview, blocked }: { preview: Preview; blocked: boolean }) {
  if (preview === 'quoting') return <Button disabled label="Getting quote…" loading onPress={() => undefined} />
  if (preview === 'wallet') {
    return (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center', minHeight: 50 }}>
        <ActivityIndicator color={color.brand} />
        <T tone={color.ink} variant="bodyStrong">
          Waiting for wallet approval
        </T>
      </View>
    )
  }
  if (preview === 'expired') return <Button icon="refresh-cw" label="Refresh quote" onPress={() => undefined} />
  if (preview === 'declined') return <Button icon="rotate-ccw" label="Try again" onPress={() => undefined} />
  if (preview === 'failed') return <Button icon="refresh-cw" label="Get a new quote" onPress={() => undefined} />
  if (blocked) return <Button disabled icon="ban" label="Price impact too high" onPress={() => undefined} />
  return (
    <Button
      accessibilityHint="Opens your wallet to approve or reject. Disabled in this preview."
      disabled
      icon="wallet"
      label="Review in wallet"
      onPress={() => undefined}
    />
  )
}

function SuccessPanel() {
  return (
    <View style={{ gap: 14 }}>
      <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }} tone="mint">
        <View style={{ alignItems: 'center', backgroundColor: color.white, borderRadius: 100, height: 56, justifyContent: 'center', width: 56 }}>
          <Icon name="circle-check" size={28} tone={color.brand} />
        </View>
        <T accessibilityRole="header" variant="title">
          Swap confirmed
        </T>
        <T style={{ textAlign: 'center' }} variant="body">
          {`You swapped ${amt(FIXTURE_QUOTE.payAmount)} SOL for ${amt(FIXTURE_QUOTE.receiveAmount)} USDC.`}
        </T>
        <Tag label="Fixture" />
      </Card>
      <Card>
        <T variant="small">Transaction signature</T>
        <T selectable tone={color.ink} variant="mono">
          {FIXTURE_TX}
        </T>
        <Button disabled icon="external-link" label="View on Solana explorer" onPress={() => undefined} variant="light" />
      </Card>
      <T variant="small">{SWAP_RISK}</T>
      <Button icon="check" label="Done" onPress={() => router.back()} variant="primary" />
    </View>
  )
}
