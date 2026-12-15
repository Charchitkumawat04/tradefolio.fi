import { router } from 'expo-router'
import { Alert, View } from 'react-native'

import { SignInPanel, useSignedIn } from '@/features/auth/sign-in-panel'
import type { Order, Portfolio } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { utcShort } from '@/features/data/format'
import {
  microUsd,
  orderStatusLine,
  priceMicro,
  qtyNano,
  signedMicroUsd,
  sortOrders,
} from '@/features/paper/paper-format'
import { orderOrigin } from '@/features/signals/plain-names'
import { PendingOrderNotice } from '@/features/paper/order-result'
import { useClosePosition, useCooldownSeconds, usePortfolio } from '@/features/paper/use-paper'
import { CapitalGate, JourneyStartLine, KillSwitchHint, useEquityLabel } from '@/features/capital/capital-gate'
import { color, radius } from '@/theme/tokens'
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

function PortfolioView({ portfolio, waiting }: { portfolio: Portfolio; waiting: number }) {
  // The capital is fixed once committed: no reset (T-PD-03 answers 409 CAPITAL_FIXED); the kill switch is in Profile.
  const equityLabel = useEquityLabel()
  const orders = sortOrders(portfolio.orders)
  const pnl = portfolio.equity_micro_usd - portfolio.starting_cash_micro_usd

  return (
    <View style={{ gap: 14 }}>
      <View style={{ borderRadius: radius.lg, gap: 12, overflow: 'hidden', padding: 20 }}>
        <T variant="meta">{equityLabel}</T>
        <T accessibilityLabel={`Equity ${microUsd(portfolio.equity_micro_usd)}`} variant="figure" tone={color.ink}>
          {microUsd(portfolio.equity_micro_usd)}
        </T>
        <T variant="meta" tone={color.ink}>
          {`${signedMicroUsd(pnl)} since the ${microUsd(portfolio.starting_cash_micro_usd, 0)} start`}
        </T>
        <JourneyStartLine />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
          <Stat dark label="Cash" value={microUsd(portfolio.cash_micro_usd)} />
          <Stat dark label="Realised" value={signedMicroUsd(portfolio.realized_pnl_micro_usd)} />
          <Stat dark label="Fees paid" value={microUsd(portfolio.fees_paid_micro_usd)} />
        </View>
        <T variant="meta" tone={color.muted}>
          {`Equity is marked at the last usable hourly close. As of ${utcShort(portfolio.as_of_ts)} UTC.`}
        </T>
      </View>

      {orders.length ? (
        orders.map((o) => <OrderRow key={o.id} order={o} waiting={waiting} />)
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

      {!orders.length ? <HowItMoves /> : null}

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

function Stat({ label, value, dark }: { label: string; value: string; dark?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <T style={{ fontSize: 10.5 }} tone={dark ? color.muted : color.muted} variant="meta">
        {label}
      </T>
      <T tone={dark ? color.ink : color.ink} variant="bodyStrong">
        {value}
      </T>
    </View>
  )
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
        <Fact
          label="Size"
          value={`${microUsd(o.notional_micro_usd)}${o.qty_nano ? ` · ${qtyNano(o.qty_nano, base)}` : ''}`}
        />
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
