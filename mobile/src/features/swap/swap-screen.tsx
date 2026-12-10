import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, View } from 'react-native'

import { validSignalId } from '@/features/core/data-access/deep-link'
import { BackButton } from '@/features/discover/market-screen'
import { GradeBadge } from '@/features/signals/signal-card'
import { useSignals } from '@/features/data/hooks'
import { SIGNAL_NOTICE } from '@/features/signals/signal-types'
import {
  FEE_RESERVE_LAMPORTS,
  impactLevel,
  isQuoteStale,
  presetAmount,
  quoteAgeMs,
  SWAP_RISK,
  type PresetPercent,
  type SignalRef,
} from '@/features/swap/review'
import { fromBaseUnits, TOKENS, type TokenSymbol } from '@/features/swap/tokens'
import { isSwapEnabled, SWAP_DISABLED_NOTICE } from '@/features/swap/flags'
import { useSwap } from '@/features/swap/use-swap'
import { color, radius } from '@/theme/tokens'
import { CoinMark } from '@/ui/coin'
import { Button, Card, Chip, Divider, Icon, type IconName, Notice, Screen, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

export { SWAP_RISK }

type Slip = 'auto' | 10 | 50 | 100

function amt(n: number, d = 2) {
  return n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })
}

// Kill switch (T-A5-05): while EXPO_PUBLIC_SWAP_ENABLED is not "true" the live screen is never mounted, so no
// quote, balance read, wallet request or /execute can start from here (deep links to /discover/swap included).
export function SwapScreen() {
  return isSwapEnabled() ? <LiveSwapScreen /> : <SwapDisabledScreen />
}

function SwapDisabledScreen() {
  return (
    <Screen
      header={
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <BackButton />
          <View style={{ flex: 1 }}>
            <T variant="small">Spot · Solana mainnet · your wallet</T>
            <T accessibilityRole="header" variant="cardTitle">
              Swap
            </T>
          </View>
        </View>
      }
    >
      <Notice body={SWAP_DISABLED_NOTICE} icon="shield-check" title="Swap unavailable" />
    </Screen>
  )
}

// Swap review (ADR 0004 §4), wired to Jupiter Swap V2 and Mobile Wallet Adapter (T-A5-03). The visual design is A7's;
// this component only supplies live state. All decisions (checks, thresholds, signing) live in features/swap/*.ts.
function LiveSwapScreen() {
  // The route parameter comes from outside the app (a deep link): only a well-formed id is used, and only for display.
  const { signal: rawSignalId } = useLocalSearchParams<{ signal?: string; market?: string }>()
  const signalId = validSignalId(rawSignalId)
  // The "from signal" context comes from the live feed (no fixtures). It is display only: nothing in the swap's
  // checks, quote or signing reads it.
  const signals = useSignals()
  const signal = signals.data?.find((s) => s.id === signalId)
  const signalRef = useMemo<SignalRef | null>(
    () =>
      signal
        ? {
            grade: signal.evidence_grade ?? 'PENDING',
            id: signal.id,
            marketLabel: signal.market_id.split('-')[0] ?? '',
            ruleName: signal.rule_name ?? '',
          }
        : null,
    [signal],
  )
  const swap = useSwap(signalRef)
  const { state, balances } = swap

  const [pay, setPay] = useState<TokenSymbol>('SOL')
  const receiveToken: TokenSymbol = pay === 'SOL' ? 'USDC' : 'SOL'
  const [slip, setSlip] = useState<Slip>('auto')
  const [preset, setPreset] = useState<PresetPercent | null>(null)
  const [noAmountHint, setNoAmountHint] = useState(false)

  // A 1 s clock only while a quote is on screen, for the quote-age row and the expiry state.
  const [nowMs, setNowMs] = useState(() => Date.now())
  const hasReview = state.review !== null
  useEffect(() => {
    if (!hasReview) return
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [hasReview])

  const review = state.review
  const busy =
    state.status === 'quoting' ||
    state.status === 'awaiting-wallet' ||
    state.status === 'executing' ||
    state.status === 'pending'
  const expired = review !== null && state.status === 'review' && isQuoteStale(review.quoteReceivedAtMs, nowMs)
  const impact = review?.priceImpactPct ?? 0
  const impactLvl = review ? review.impact : impactLevel(impact)
  const payBalance = balances[pay]
  // Device finding (10:20): never a placeholder "0.00" while the balance loads; exact decimals once it has loaded.
  const payBalanceText = swap.balancesLoading
    ? 'loading…'
    : payBalance === null
      ? 'unavailable'
      : `${fromBaseUnits(payBalance, TOKENS[pay])} ${pay}`
  const feeReserveSol = fromBaseUnits(FEE_RESERVE_LAMPORTS, TOKENS.SOL)

  function quoteFor(percent: PresetPercent, slippage: Slip, token: TokenSymbol) {
    const base = presetAmount(percent, token, balances)
    if (base <= 0n) {
      setNoAmountHint(true)
      return
    }
    setNoAmountHint(false)
    void swap.requestQuote({
      amountBase: base,
      input: token,
      output: token === 'SOL' ? 'USDC' : 'SOL',
      slippageBps: slippage === 'auto' ? undefined : slippage,
    })
  }

  function onPreset(percent: PresetPercent) {
    setPreset(percent)
    quoteFor(percent, slip, pay)
  }

  function onSlippage(next: Slip) {
    setSlip(next)
    if (preset !== null) quoteFor(preset, next, pay)
  }

  function onDirection() {
    if (busy) return
    swap.reset()
    setPreset(null)
    setNoAmountHint(false)
    setPay(receiveToken)
  }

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
          </View>
        </View>
      }
    >
      {state.status === 'success' && state.success ? (
        <SuccessPanel
          explorerUrl={state.success.explorerUrl}
          minimumReceived={`${fromBaseUnits(state.success.minimumReceived.base, TOKENS[state.success.minimumReceived.symbol])} ${state.success.minimumReceived.symbol}`}
          paid={`${fromBaseUnits(state.success.paid.base, TOKENS[state.success.paid.symbol])} ${state.success.paid.symbol}`}
          signature={state.success.signature}
        />
      ) : (
        <>
          {/* You pay */}
          <View style={{ gap: 6 }}>
            <Card style={{ gap: 10 }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
                <T variant="small">You pay</T>
                <T variant="micro">{`Balance ${payBalanceText}`}</T>
              </View>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                <T style={{ flex: 1 }} variant="price">
                  {state.status === 'quoting' ? '…' : review ? review.pay.amount : '—'}
                </T>
                <TokenPill token={pay} />
              </View>
              <T variant="small">{review?.pay.usd != null ? `≈ $${amt(review.pay.usd)}` : ' '}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="25%" onPress={() => !busy && onPreset(25)} selected={preset === 25} />
                <Chip label="50%" onPress={() => !busy && onPreset(50)} selected={preset === 50} />
                <Chip
                  accessibilityLabel={pay === 'SOL' ? `Max, keeps ${feeReserveSol} SOL for network fees` : 'Max'}
                  label="Max"
                  onPress={() => !busy && onPreset(100)}
                  selected={preset === 100}
                />
              </View>
              <T variant="micro">
                {pay === 'SOL'
                  ? `Presets use your wallet balance, never the signal. Max keeps ${feeReserveSol} SOL for fees.`
                  : 'Presets use your wallet balance, never the signal. Network fees are paid in SOL.'}
              </T>
            </Card>

            <View style={{ alignItems: 'center', marginVertical: -22, zIndex: 2 }}>
              <Pressable
                accessibilityLabel="Swap direction"
                accessibilityRole="button"
                onPress={onDirection}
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
                  {state.status === 'quoting' ? '…' : review ? review.receive.amount : '—'}
                </T>
                <TokenPill token={receiveToken} />
              </View>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
                <Icon name="shield-check" size={14} tone={color.brand} />
                <T tone={color.ink} variant="small">
                  {review
                    ? `Minimum received ${review.minReceived.amount} ${receiveToken} after slippage and fees`
                    : 'Minimum received appears with the quote'}
                </T>
              </View>
            </Card>
          </View>

          {/* Details */}
          <Card style={{ gap: 0, paddingVertical: 8 }}>
            <Detail
              icon={impactLvl === 'ok' ? 'gauge' : 'triangle-alert'}
              label="Price impact (Jupiter, advisory)"
              tone={impactLvl === 'block' ? color.coralInk : impactLvl === 'warn' ? color.amberInk : color.ink}
              value={review ? `${impact.toFixed(2)}%` : '—'}
            />
            <Divider />
            <Detail icon="route" label="Route via Jupiter" value={review ? review.route : '—'} />
            <Divider />
            <Detail
              icon="receipt"
              label="Jupiter fee (est.)"
              value={
                review
                  ? `${review.jupiterFee.amount} ${review.jupiterFee.symbol}${review.jupiterFee.usd != null ? ` · ≈ $${amt(review.jupiterFee.usd, 4)}` : ''}`
                  : '—'
              }
            />
            <Divider />
            <Detail
              icon="fuel"
              label="Network fee (est.)"
              value={
                review
                  ? `${review.networkFee.sol} SOL${review.networkFee.usd != null ? ` · ≈ $${amt(review.networkFee.usd, 4)}` : ''}`
                  : '—'
              }
            />
            {review?.accountRent ? (
              <>
                <Divider />
                <Detail icon="wallet" label="Token account, one-off" value={`${review.accountRent.sol} SOL`} />
              </>
            ) : null}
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
                  {slip === 'auto'
                    ? `Auto (Jupiter)${review ? ` · ${(review.slippage.bps / 100).toFixed(2)}%` : ''}`
                    : `${(slip / 100).toFixed(1)}%`}
                </T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Chip label="Auto" onPress={() => !busy && onSlippage('auto')} selected={slip === 'auto'} />
                <Chip label="0.1%" onPress={() => !busy && onSlippage(10)} selected={slip === 10} />
                <Chip label="0.5%" onPress={() => !busy && onSlippage(50)} selected={slip === 50} />
                <Chip label="1.0%" onPress={() => !busy && onSlippage(100)} selected={slip === 100} />
              </View>
              <T variant="micro">Manual slippage is capped at 1%.</T>
            </View>
            <Divider />
            <Detail
              icon="timer"
              label="Quote age"
              tone={expired ? color.amberInk : color.ink}
              value={
                review
                  ? expired
                    ? `${Math.floor(quoteAgeMs(review.quoteReceivedAtMs, nowMs) / 1000)} s · expired`
                    : `${Math.floor(quoteAgeMs(review.quoteReceivedAtMs, nowMs) / 1000)} s · refreshed before signing after 30 s`
                  : '—'
              }
            />
          </Card>

          {review && impactLvl !== 'ok' ? (
            <Notice
              body={
                impactLvl === 'block'
                  ? 'This trade would move the price by more than 5%. Swapping is disabled; try a smaller amount.'
                  : 'This trade moves the price by more than 1%. You may receive noticeably less.'
              }
              icon="triangle-alert"
              title={impactLvl === 'block' ? 'Price impact too high' : 'High price impact'}
              tone={impactLvl === 'block' ? 'danger' : 'warning'}
            />
          ) : null}

          {review?.usdcAssumedAtPar ? (
            <T variant="micro">USDC is shown at $1.00. SOL in USD uses tradefolio.fi’s market quote.</T>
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

          <StatePanel
            balancesKnown={balances.SOL !== null && !swap.balancesLoading}
            connected={swap.connected}
            expired={expired}
            noAmountHint={noAmountHint}
            onMainnet={swap.onMainnet}
            state={state}
          />

          <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: 8 }}>
            <Icon name="shield-alert" size={16} tone={color.coralInk} />
            <T style={{ flex: 1 }} tone={color.ink} variant="small">
              {SWAP_RISK}
            </T>
          </View>

          <PrimaryAction
            balanceBlocked={noAmountHint}
            balancesKnown={balances.SOL !== null && !swap.balancesLoading}
            expired={expired}
            hasPreset={preset !== null}
            onConfirm={() => void swap.confirmAndSign()}
            onProfile={() => router.push('/profile')}
            onRetry={() => void swap.retryQuote()}
            onSwitchToMainnet={swap.switchToMainnet}
            state={state}
            wallet={{ connected: swap.connected, onMainnet: swap.onMainnet }}
          />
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

function Detail({
  icon,
  label,
  value,
  tone = color.ink,
}: {
  icon: IconName
  label: string
  value: string
  tone?: string
}) {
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

function StatePanel({
  state,
  expired,
  connected,
  onMainnet,
  balancesKnown,
  noAmountHint,
}: {
  state: ReturnType<typeof useSwap>['state']
  expired: boolean
  connected: boolean
  onMainnet: boolean
  balancesKnown: boolean
  noAmountHint: boolean
}) {
  if (!connected) {
    return <Notice body="Connect your wallet in Profile to get a quote." icon="wallet" title="Wallet not connected" />
  }
  if (!onMainnet) {
    return (
      <Notice
        body="Swaps run on Solana mainnet. Switch the app to mainnet; your wallet must be on mainnet too."
        icon="triangle-alert"
        title="App is not on mainnet"
        tone="warning"
      />
    )
  }
  switch (state.status) {
    case 'quoting':
      return (
        <Notice
          icon="loader"
          title="Getting a quote from Jupiter…"
          body="Prices and fees appear when the quote arrives."
        />
      )
    case 'awaiting-wallet':
      return (
        <Notice
          body="Approve or reject in your wallet app. tradefolio.fi cannot see or change this step."
          icon="wallet"
          title="Waiting for your wallet…"
        />
      )
    case 'executing':
      return <Notice body="Sending your signed swap to Jupiter. Keep the app open." icon="loader" title="Executing…" />
    case 'pending':
      return (
        <Notice
          body={`${state.error?.message ?? ''}${state.pending ? ` Transaction: ${state.pending.signature}` : ''}`}
          icon="clock"
          title="Checking your swap on Solana"
          tone="warning"
        />
      )
    case 'error': {
      const e = state.error
      if (!e) return null
      const declined = e.code === 'DECLINED'
      return (
        <Notice
          body={e.signature ? `${e.message} Signature: ${e.signature}` : e.message}
          icon={declined ? 'circle-x' : 'circle-alert'}
          title={declined ? 'You declined in your wallet' : errorTitle(e.code)}
          tone={
            declined || e.code === 'QUOTE_EXPIRED' || e.code === 'WRONG_CLUSTER' || e.code === 'NOT_CONNECTED'
              ? 'neutral'
              : 'danger'
          }
        />
      )
    }
    default:
      break
  }
  if (expired) {
    return (
      <Notice
        icon="timer-reset"
        title="Quote expired"
        body="Quotes older than 30 seconds are refreshed before you sign."
        tone="warning"
      />
    )
  }
  if (noAmountHint) {
    return (
      <Notice
        body={
          balancesKnown
            ? 'Your balance is too low for this preset after keeping SOL for fees.'
            : 'Your balance could not be loaded yet. Try again in a moment.'
        }
        icon="info"
        title="No amount to swap"
      />
    )
  }
  return null
}

function errorTitle(code: string) {
  switch (code) {
    case 'SLIPPAGE_EXCEEDED':
      return 'Swap failed: slippage exceeded'
    case 'QUOTE_EXPIRED':
      return 'Quote expired'
    case 'INSUFFICIENT_SOL_FEES':
      return 'Not enough SOL for fees'
    case 'INSUFFICIENT_FUNDS':
      return 'Not enough balance'
    case 'NETWORK':
      return 'Network error'
    case 'WRONG_CLUSTER':
      return 'Wrong network'
    case 'EXECUTE_UNKNOWN':
      return 'Result unknown'
    case 'SIGNED_DISCARDED':
      return 'Signature discarded, nothing sent'
    case 'PRICE_BOUND_FAILED':
    case 'PRICE_BOUND_UNAVAILABLE':
      return 'Price check failed'
    case 'BALANCE_UNAVAILABLE':
      return 'Balance not loaded'
    case 'SWAP_DISABLED':
      return 'Swap unavailable'
    case 'PRICE_IMPACT_BLOCKED':
      return 'Price impact too high'
    case 'VERIFY_FAILED':
      return 'Transaction not signed'
    default:
      return 'Swap not completed'
  }
}

function PrimaryAction({
  state,
  expired,
  balanceBlocked,
  balancesKnown,
  hasPreset,
  wallet,
  onConfirm,
  onRetry,
  onProfile,
  onSwitchToMainnet,
}: {
  state: ReturnType<typeof useSwap>['state']
  expired: boolean
  balanceBlocked: boolean
  balancesKnown: boolean
  hasPreset: boolean
  wallet: { connected: boolean; onMainnet: boolean }
  onConfirm: () => void
  onRetry: () => void
  onProfile: () => void
  onSwitchToMainnet: () => void
}) {
  if (!wallet.connected) return <Button icon="wallet" label="Connect your wallet" onPress={onProfile} />
  if (!wallet.onMainnet) return <Button icon="refresh-cw" label="Switch to mainnet" onPress={onSwitchToMainnet} />
  if (state.status === 'quoting') return <Button disabled label="Getting quote…" loading onPress={() => undefined} />
  if (state.status === 'pending')
    return <Button disabled icon="clock" label="Checking on Solana…" loading onPress={() => undefined} />
  if (state.status === 'awaiting-wallet' || state.status === 'executing') {
    return (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center', minHeight: 50 }}>
        <ActivityIndicator color={color.brand} />
        <T tone={color.ink} variant="bodyStrong">
          {state.status === 'awaiting-wallet' ? 'Waiting for wallet approval' : 'Executing swap'}
        </T>
      </View>
    )
  }
  if (state.status === 'error') {
    const code = state.error?.code
    if (code === 'DECLINED') return <Button icon="rotate-ccw" label="Try again" onPress={onRetry} />
    if (code === 'WRONG_CLUSTER')
      return <Button icon="refresh-cw" label="Switch to mainnet" onPress={onSwitchToMainnet} />
    if (code === 'EXECUTE_UNKNOWN')
      return <Button disabled icon="clock" label="Check your wallet first" onPress={() => undefined} />
    return <Button icon="refresh-cw" label="Get a new quote" onPress={onRetry} />
  }
  if (state.status === 'review' && state.review) {
    if (expired) return <Button icon="refresh-cw" label="Refresh quote" onPress={onRetry} />
    if (!state.review.canSwap)
      return (
        <Button
          disabled
          icon="ban"
          label={state.review.blockReason === 'PRICE_IMPACT_BLOCKED' ? 'Price impact too high' : 'Price check failed'}
          onPress={() => undefined}
        />
      )
    return (
      <Button
        accessibilityHint="Opens your wallet to approve or reject."
        icon="wallet"
        label="Review in wallet"
        onPress={onConfirm}
      />
    )
  }
  // Device finding (10:20): when the balance gate blocks a preset, say so instead of "Getting amount…".
  return (
    <Button
      disabled
      icon="wallet"
      label={
        balanceBlocked
          ? balancesKnown
            ? 'Balance too low'
            : 'Balance not loaded yet'
          : hasPreset
            ? 'Getting amount…'
            : 'Choose an amount'
      }
      onPress={() => undefined}
    />
  )
}

function SuccessPanel({
  paid,
  minimumReceived,
  signature,
  explorerUrl,
}: {
  paid: string
  minimumReceived: string
  signature: string
  explorerUrl: string
}) {
  return (
    <View style={{ gap: 14 }}>
      <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }} tone="mint">
        <View
          style={{
            alignItems: 'center',
            backgroundColor: color.white,
            borderRadius: 100,
            height: 56,
            justifyContent: 'center',
            width: 56,
          }}
        >
          <Icon name="circle-check" size={28} tone={color.brand} />
        </View>
        <T accessibilityRole="header" variant="title">
          Swap confirmed
        </T>
        <T style={{ textAlign: 'center' }} variant="body">
          {`You swapped ${paid} and received at least ${minimumReceived}. The exact amount is on the explorer.`}
        </T>
      </Card>
      <Card>
        <T variant="small">Transaction signature</T>
        <T selectable tone={color.ink} variant="mono">
          {signature}
        </T>
        <Button
          icon="external-link"
          label="View on Solana explorer"
          onPress={() => void Linking.openURL(explorerUrl)}
          variant="light"
        />
      </Card>
      <T variant="small">{SWAP_RISK}</T>
      <Button icon="check" label="Done" onPress={() => router.back()} variant="primary" />
    </View>
  )
}
