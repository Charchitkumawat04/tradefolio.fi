import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { type SignInFlow, SignInPanel, useSignedIn } from '@/features/auth/sign-in-panel'
import { SetCapitalButton, useNeedsCapital } from '@/features/capital/set-capital'
import { useOrderSize, usePlanCheck } from '@/features/discipline/order-check'
import { signalSubject } from '@/features/discipline/subject'
import type { SignalRecord } from '@/features/data/api'
import { canPaperTrade } from '@/features/paper/order-plan'
import { OrderResultNotice, PendingOrderNotice } from '@/features/paper/order-result'
import { unavailablePanel } from '@/features/paper/unavailable-panel'
import { hasActiveOrder, microUsd, ORDER_SIZES_USD, usdToMicro } from '@/features/paper/paper-format'
import { STOP_BEYOND, openLabel, parseLeverage, positionLabel, readout, stopBeyondLiquidation, LEVERAGE_RANGE } from '@/features/paper/ticket'
import { LeverageField, ReadoutRows, TicketNotice } from '@/features/paper/ticket-form'
import { useCooldownSeconds, usePendingOrder, usePlaceOrder, usePortfolio } from '@/features/paper/use-paper'
import { useCandles } from '@/features/data/hooks'
import { color } from '@/theme/tokens'
import { Button, Chip, Icon, Notice, Section } from '@/ui/primitives'
import { T } from '@/ui/text'

/**
 * "Paper trade this plan": virtual only, long (a signal's plan is long). T-PD-28 A: leverage 1× to 125× (typed, quick
 * buttons), the chip is the margin, with the live read-out and the leverage notice; the plan check runs at the position
 * size (margin × leverage). Needs a signed-in wallet; says what will happen before it happens.
 * `nowSec` only decides whether the button is shown. Eligibility is judged again at the tap with a fresh clock and a
 * freshly fetched signal and price (order-flow.ts), so a stale screen cannot place an order the plan no longer allows.
 */
export function PaperOrderCard({
  signal,
  nowSec,
  signInFlow,
}: {
  signal: SignalRecord
  nowSec: number
  /** When the screen has its own sign-in button (the sticky bar), the panel here only explains and reports errors. */
  signInFlow?: SignInFlow
}) {
  const { session, signedIn } = useSignedIn()
  const wallet = session?.address ?? null
  const portfolio = usePortfolio()
  const place = usePlaceOrder()
  const pending = usePendingOrder(wallet)
  const waiting = useCooldownSeconds(wallet)
  const [sizeUsd, setSizeUsd] = useOrderSize()
  const [showFills, setShowFills] = useState(false)
  const [leverageText, setLeverage] = useState('1')
  const leverage = parseLeverage(leverageText)
  const lev = leverage ?? 1
  const candles = useCandles(signal.market_id, 500)
  const close = candles.data?.candles.at(-1)?.c ?? null
  const beyond = !!signal.sl_pct && stopBeyondLiquidation(signal.sl_pct, lev)
  const levError = leverage === null ? LEVERAGE_RANGE : beyond ? STOP_BEYOND : null
  // The pre-trade check against the user's plan, and the diary entry (T-PD-01, PLAN_DIARY.md (c)), at the position size.
  const plan = usePlanCheck({ ...signalSubject(signal), leverage: lev, side: 'long' }, sizeUsd * lev)
  const needsCapital = useNeedsCapital()
  const check = canPaperTrade(signal, nowSec)

  if (!check.ok) {
    // No action heading for an action that cannot be taken (T-DT-05 A-11); when the signal is over, the next step.
    const panel = unavailablePanel(check)!
    return (
      <View style={{ gap: 14 }}>
        <PendingOrderNotice />
        <Section>
          <T accessibilityRole="header" variant="bodyStrong">
            {panel.title}
          </T>
          <T variant="meta">{panel.body}</T>
          {panel.offerCurrent ? (
            <Button
              icon="compass"
              label="See current signals"
              onPress={() => router.push('/discover')}
              variant="secondary"
            />
          ) : null}
          {panel.offerOwnIdea ? (
            <Button
              icon="receipt"
              label="New paper trade"
              onPress={() => router.push('/play/new-trade')}
              variant="secondary"
            />
          ) : null}
        </Section>
      </View>
    )
  }

  if (!signedIn) {
    return (
      <SignInPanel
        explainOnly={!!signInFlow}
        flow={signInFlow}
        why="Sign in to save virtual trades. Setting up a new paper portfolio costs a Solana network fee."
      />
    )
  }

  if (needsCapital) {
    // Signed in, no committed paper capital yet (PLAN_DIARY.md (f).1): the way to the commitment, not the order.
    return (
      <Section>
        <T accessibilityRole="header" variant="bodyStrong">
          Paper trade this signal
        </T>
        <T variant="meta">
          Choose your paper capital once before your first paper order. Solana charges a network fee in SOL for it.
        </T>
        <SetCapitalButton />
      </Section>
    )
  }

  const busy = portfolio.data ? hasActiveOrder(portfolio.data.orders) : false
  const blocked = busy || !!pending || pending === undefined || waiting > 0 || levError !== null
  const result = place.data
  const placeLabel = openLabel('long')
  const action = blocked
    ? {
        disabled: true,
        label: waiting > 0 ? `Wait ${waiting}s` : pending ? 'Check the waiting order first' : placeLabel,
        variant: 'primary' as const,
      }
    : plan.button(placeLabel)

  return (
    <Section>
      {plan.offer}
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <Icon name="receipt" size={18} tone={color.ink} />
        <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
          Paper trade this signal
        </T>
      </View>
      {/* T-PD-08 B10 (UXR cut "Real card"): the short facts stay visible; the full fill rule is one tap away. */}
      <T variant="noteStrong">{`Virtual · ${positionLabel('long', lev)}`}</T>
      <T variant="meta">Next hourly open · fees + slippage. Signal exits use the latest close at tap.</T>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showFills }}
        hitSlop={0}
        onPress={() => setShowFills((v) => !v)}
        style={{ alignItems: 'center', flexDirection: 'row', gap: 6, minHeight: 48 }}
      >
        <View style={showFills ? { transform: [{ rotate: '180deg' }] } : undefined}>
          <Icon name="chevron-down" size={16} tone={color.ink} />
        </View>
        <T variant="noteStrong">How fills work</T>
      </Pressable>
      {showFills ? (
        <T variant="meta">
          The order stays pending until the next hourly bar opens, then fills at that open plus modelled slippage, with
          fees on both sides. Stop and target are this signal&apos;s percentages applied to the latest close at the
          moment you tap.
        </T>
      ) : null}
      <T variant="noteStrong">Margin (virtual)</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ORDER_SIZES_USD.map((v) => (
          <Chip
            accessibilityLabel={`${microUsd(usdToMicro(v), 0)} virtual margin`}
            key={v}
            label={microUsd(usdToMicro(v), 0)}
            onPress={() => setSizeUsd(v)}
            selected={sizeUsd === v}
          />
        ))}
      </View>
      <LeverageField error={levError} onChange={setLeverage} text={leverageText} />
      <ReadoutRows r={readout({ closeMicro: close, leverage: lev, marginUsd: sizeUsd, side: 'long', slPct: signal.sl_pct ?? null })} />
      {plan.block}
      <PendingOrderNotice />
      {busy ? (
        <Notice
          body="Close or cancel it in Play first. One paper position at a time."
          icon="info"
          title="You already have a paper order open"
        />
      ) : null}
      {place.isError ? (
        <Notice
          body="Something went wrong before the order was sent. Try again."
          icon="circle-alert"
          tone="warning"
          title="Order not placed"
        />
      ) : null}
      <OrderResultNotice result={result} />
      {plan.after}
      {blocked ? null : plan.banner}
      <TicketNotice />
      <Button
        disabled={action.disabled}
        icon="receipt"
        label={action.label}
        loading={place.isPending}
        // The check ran at the position size; the order sends the margin (the chip) and the leverage.
        onPress={() => plan.onPress((order) => place.mutateAsync({ ...order, leverage: lev, sizeUsd: order.sizeUsd / lev }))}
        variant={action.variant}
      />
      {blocked ? null : plan.line}
    </Section>
  )
}
