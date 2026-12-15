import { router } from 'expo-router'
import { Alert, View } from 'react-native'

import { SignInPanel, useSignedIn } from '@/features/auth/sign-in-panel'
import type { Order, Portfolio } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { utcShort } from '@/features/data/format'
import { microUsd, orderStatusLine, priceMicro, qtyNano, signedMicroUsd } from '@/features/paper/paper-format'
import { PnlRing } from '@/features/paper/pnl-ring'
import { TradeCard } from '@/features/paper/trade-card'
import { dayTotalText, filledPositionMicro, groupByDay, journeyFigures, summaryCards } from '@/features/paper/trade-summary'
import { orderOrigin } from '@/features/signals/plain-names'
import { PendingOrderNotice } from '@/features/paper/order-result'
import { useClosePosition, useCooldownSeconds, usePortfolio } from '@/features/paper/use-paper'
import { CapitalGate, JourneyStartLine, KillSwitchHint } from '@/features/capital/capital-gate'
import { useJourney } from '@/features/capital/use-capital'
import { useNowSec } from '@/features/subscription/use-subscription'
import { color, radius, space } from '@/theme/tokens'
import { CardGrid, SectionHeader, StatCard } from '@/ui/kit'
import { Button, Icon, Notice, Section, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

// Paper portfolio (Play tab). Virtual money only. Equity, cash and P&L are the server's integers, formatted exactly;
// the server marks equity at the last usable (non-flat) hourly close, so a gap in the data never prices it at zero.
export function PaperPortfolio() {
  const { session, signedIn } = useSignedIn()
  const portfolio = usePortfolio()
  const waiting = useCooldownSeconds(session?.address)

  if (!signedIn) {
    return (
      <View style={{ gap: 14 }}>
        <PaperIntro />
        <SignInPanel why="Sign in to save virtual trades. Signing in moves no funds. Setting up a new paper portfolio costs a Solana network fee." />
        <HowItMoves />
      </View>
    )
  }

  if (portfolio.isLoading) {
    return (
      <View style={{ gap: 14 }}>
        <Skeleton height={150} style={{ borderRadius: radius.lg }} />
        <Skeleton height={120} style={{ borderRadius: radius.lg }} />
      </View>
    )
  }

  if (portfolio.isError || !portfolio.data) {
    return (
      <View style={{ gap: 14 }}>
        <Notice
          action={
            <Button
              disabled={waiting > 0}
              icon="refresh-cw"
              label={waiting > 0 ? `Retry in ${waiting}s` : 'Retry'}
              onPress={() => void portfolio.refetch()}
              variant="secondary"
            />
          }
          body={plainApiError(portfolio.error)}
          icon="wifi-off"
          title="Paper portfolio unavailable"
          tone="danger"
        />
      </View>
    )
  }

  return (
    <CapitalGate>
      <View style={{ gap: 14 }}>
        {/* T-PD-16: a paper trade from your own idea, when no signal is live. */}
        <Button icon="receipt" label="New paper trade" onPress={() => router.push('/play/new-trade')} />
        <PendingOrderNotice />
        <PortfolioView portfolio={portfolio.data} waiting={waiting} />
      </View>
    </CapitalGate>
  )
}

function PaperIntro() {
  return (
    <View style={{ borderRadius: radius.lg, gap: 12, overflow: 'hidden', padding: 20 }}>
      <T variant="meta">Paper portfolio</T>
      <T variant="screenTitle" tone={color.ink}>
        Practise with virtual money.
      </T>
      <T variant="body" tone={color.ink}>
        Virtual orders fill at the next completed hourly bar, with fees and slippage modelled. Paper trades are virtual:
        no deposits, payouts or prizes.
      </T>
    </View>
  )
}

function HowItMoves() {
  return (
    <Section>
      <T accessibilityRole="header" variant="bodyStrong">
        How a paper trade moves
      </T>
      <Step
        icon="clock"
        text="Pending until the next hourly bar opens, then filled at that open plus modelled slippage"
        title="Pending"
      />
      <Step icon="activity" text="Open with your stop, target and time limit" title="Open" />
      <Step icon="flag" text="Closed by target, stop, timeout or by you; net of fees on both sides" title="Closed" />
      <T variant="meta">
        Existing paper portfolios keep their starting capital. For a new portfolio or a kill-switch restart, approve a
        real Solana transaction. It records your wallet address, journey number and virtual capital publicly and costs a
        network fee in SOL. For your first portfolio it sends no money to anyone. A restart after the kill switch costs
        5 USDC. Capital is fixed for that journey.
      </T>
    </Section>
  )
}

function Step({ icon, title, text }: { icon: 'clock' | 'activity' | 'flag'; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: color.paperSunk,
          borderRadius: radius.sm,
          height: 36,
          justifyContent: 'center',
          width: 36,
        }}
      >
        <Icon name={icon} size={16} tone={color.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="bodyStrong">{title}</T>
        <T variant="meta">{text}</T>
      </View>
    </View>
  )
}

function PortfolioView({ portfolio }: { portfolio: Portfolio; waiting: number }) {
  // The capital is fixed once committed: no reset (T-PD-03 answers 409 CAPITAL_FIXED); the kill switch is in Profile.
  // T-PD-26: the net paper result ring, four figures, then one card per paper trade grouped by UTC day.
  const journey = useJourney()
  // T-PD-30 (QAS finding 5): the journey's figures from the server, never a sum of the newest 100 orders.
  const sums = journeyFigures(portfolio.journey_stats)
  const nowSec = useNowSec()
  const groups = groupByDay(portfolio.orders, nowSec)
  const cards = summaryCards(sums, {
    equityMicro: portfolio.equity_micro_usd,
    feesMicro: sums?.feesMicro ?? null,
    startMicro: portfolio.starting_cash_micro_usd,
  })

  return (
    <View style={{ gap: 14 }}>
      <PnlRing journey={journey} sums={sums} />
      <CardGrid>
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} sub={c.sub} value={c.value} />
        ))}
      </CardGrid>
      <JourneyStartLine />
      <T variant="meta" tone={color.muted}>
        {`Paper balance is marked at the last usable hourly close. As of ${utcShort(portfolio.as_of_ts)} UTC.`}
      </T>

      {groups.length ? (
        groups.map((g) => (
          <View key={g.dayStart} style={{ gap: space[3] }}>
            <SectionHeader
              right={
                dayTotalText(g) ? (
                  <T tone={(g.totalMicro ?? 0) > 0 ? color.up : (g.totalMicro ?? 0) < 0 ? color.down : color.ink} variant="meta">
                    {dayTotalText(g)}
                  </T>
                ) : undefined
              }
              title={g.label}
            />
            {g.orders.map((o) => (
              <TradeCard key={o.id} order={o} />
            ))}
          </View>
        ))
      ) : (
        <Section>
          <T variant="bodyStrong">No paper trades yet.</T>
          <T variant="body">
            Open a signal on Discover and use &ldquo;Paper trade this plan&rdquo;. It stays pending until the next
            hourly bar opens.
          </T>
          <Button icon="compass" label="Browse signals" onPress={() => router.push('/discover')} variant="secondary" />
        </Section>
      )}

      {!groups.length ? <HowItMoves /> : null}

      {/* Who is signed in, and Sign out, are in Profile (T-A5-12 item 23). */}
      <Section>
        <KillSwitchHint />
        <T variant="meta">
          Paper trading is virtual: orders fill at the next hourly open plus modelled slippage, and fees are charged on
          both sides. Historical research, not financial advice.
        </T>
      </Section>
    </View>
  )
}

/**
 * T-PD-26: the existing detail of one paper trade, opened from its card (/play/trade/[id]). Cancel or close stays here.
 */
export function PaperTradeDetail({ id }: { id: string }) {
  const portfolio = usePortfolio()
  const { session } = useSignedIn()
  const waiting = useCooldownSeconds(session?.address)
  const order = portfolio.data?.orders.find((o) => o.id === id)
  if (portfolio.isLoading) return <Skeleton height={240} style={{ borderRadius: radius.lg }} />
  if (!order)
    return (
      <Notice
        body={portfolio.isError ? plainApiError(portfolio.error) : 'This paper trade is not in the current journey.'}
        icon="circle-alert"
        title="Paper trade not found"
        tone="warning"
      />
    )
  return <OrderRow order={order} waiting={waiting} />
}

function OrderRow({ order: o, waiting }: { order: Order; waiting: number }) {
  const close = useClosePosition()
  const base = o.market_id.split('-')[0] ?? ''
  const active = o.status === 'OPEN' || o.status === 'PENDING'
  const closing = o.status === 'OPEN' && o.close_requested
  const pnl = o.pnl_micro_usd
  // Only what the order record already holds (its setup id). No link: the record has no signal id to open.
  const origin = orderOrigin(o)

  function confirmClose() {
    Alert.alert(
      o.status === 'PENDING' ? 'Cancel this paper order?' : 'Close this paper position?',
      o.status === 'PENDING'
        ? 'The order has not filled yet. It will be cancelled and nothing is charged.'
        : 'It closes at the next hourly open, plus modelled slippage and fees. That price is not known yet.',
      [
        { style: 'cancel', text: 'Keep it' },
        {
          onPress: () => close.mutate(o.id),
          style: 'destructive',
          text: o.status === 'PENDING' ? 'Cancel order' : 'Close',
        },
      ],
    )
  }

  return (
    <Section>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' }}>
        <T accessibilityRole="header" variant="bodyStrong">{`${o.direction === 'LONG' ? 'Long' : 'Short'} ${base}`}</T>
        {pnl !== null && pnl !== undefined ? (
          <T tone={pnl > 0 ? color.up : pnl < 0 ? color.down : color.ink} variant="bodyStrong">
            {signedMicroUsd(pnl)}
          </T>
        ) : null}
      </View>
      {origin ? <T variant="meta">{`From: ${origin}`}</T> : null}
      <T tone={color.ink} variant="meta">
        {orderStatusLine(o)}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
        {/* T-PD-30 (QAS finding 3): the margin as sent; the position from the actual filled quantity. */}
        <Fact label="Margin" value={microUsd(o.notional_micro_usd)} />
        {filledPositionMicro(o) !== null ? (
          <Fact label="Position" value={`${microUsd(filledPositionMicro(o)!)} · ${qtyNano(o.qty_nano!, base)}`} />
        ) : null}
        <Fact label="Stop" value={priceMicro(o.sl_price)} />
        <Fact label="Target" value={priceMicro(o.tp_price)} />
        <Fact label="Time limit" value={`${o.horizon_bars}h`} />
        {o.entry_price ? (
          <Fact
            label="Filled at"
            value={`${priceMicro(o.entry_price)}${o.entry_ts ? ` · ${utcShort(o.entry_ts)} UTC` : ''}`}
          />
        ) : null}
        {o.exit_price ? (
          <Fact label="Exit" value={`${priceMicro(o.exit_price)}${o.exit_ts ? ` · ${utcShort(o.exit_ts)} UTC` : ''}`} />
        ) : null}
        <Fact label="Fees" value={microUsd(o.fees_micro_usd)} />
      </View>
      <T variant="meta">
        {o.status === 'PENDING'
          ? 'Fills at the next hourly open plus modelled slippage. Fees are charged on both sides.'
          : 'Slippage is already inside the fill price. Fees are charged on both sides.'}
      </T>
      {close.isError ? (
        <Notice
          body={plainApiError(close.error)}
          icon="circle-alert"
          title="Could not update the order"
          tone="warning"
        />
      ) : null}
      {active && !closing ? (
        <Button
          disabled={waiting > 0}
          icon="circle-x"
          label={waiting > 0 ? `Wait ${waiting}s` : o.status === 'PENDING' ? 'Cancel order' : 'Close at next open'}
          loading={close.isPending}
          onPress={confirmClose}
          variant="secondary"
        />
      ) : null}
    </Section>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2, minWidth: '45%' }}>
      <T style={{ fontSize: 10.5 }} tone={color.muted} variant="meta">
        {label}
      </T>
      <T tone={color.ink} variant="meta">
        {value}
      </T>
    </View>
  )
}
