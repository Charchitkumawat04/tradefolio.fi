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
import { useClosePosition, useCooldownSeconds, usePortfolio, useResetPaper } from '@/features/paper/use-paper'
import { color, radius } from '@/theme/tokens'
import { Gradient } from '@/ui/gradient'
import { Button, Card, Eyebrow, Icon, Notice, Skeleton } from '@/ui/primitives'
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
        <SignInPanel why="Paper trades are saved to your wallet address, so your virtual portfolio is there next time." />
        <HowItMoves />
      </View>
    )
  }

  if (portfolio.isLoading) {
    return (
      <View style={{ gap: 14 }}>
        <Skeleton height={150} style={{ borderRadius: radius.card }} />
        <Skeleton height={120} style={{ borderRadius: radius.card }} />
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
              variant="light"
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
    <View style={{ gap: 14 }}>
      <PendingOrderNotice />
      <PortfolioView portfolio={portfolio.data} waiting={waiting} />
    </View>
  )
}

function PaperIntro() {
  return (
    <View style={{ borderRadius: radius.card, gap: 12, overflow: 'hidden', padding: 20 }}>
      <Gradient glow name="cta" radius={radius.card} />
      <Eyebrow label="Paper portfolio" onDark />
      <T variant="title" tone="#fff">
        Practise with virtual money.
      </T>
      <T variant="body" tone={color.onDark}>
        Virtual orders fill at the next completed hourly bar, with fees and slippage modelled. No real money is ever
        involved.
      </T>
    </View>
  )
}

function HowItMoves() {
  return (
    <Card>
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
      <T variant="small">Resetting the portfolio will always ask you to confirm first.</T>
    </Card>
  )
}

function Step({ icon, title, text }: { icon: 'clock' | 'activity' | 'flag'; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: color.mint100,
          borderRadius: radius.tile,
          height: 36,
          justifyContent: 'center',
          width: 36,
        }}
      >
        <Icon name={icon} size={16} tone={color.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="bodyStrong">{title}</T>
        <T variant="small">{text}</T>
      </View>
    </View>
  )
}

function PortfolioView({ portfolio, waiting }: { portfolio: Portfolio; waiting: number }) {
  const reset = useResetPaper()
  const orders = sortOrders(portfolio.orders)
  const pnl = portfolio.equity_micro_usd - portfolio.starting_cash_micro_usd

  function confirmReset() {
    Alert.alert(
      'Reset paper portfolio?',
      `This sets your virtual cash back to ${microUsd(portfolio.starting_cash_micro_usd, 0)} and cancels any pending or open paper order. Your past trades stay in the record. Nothing real is affected.`,
      [
        { style: 'cancel', text: 'Cancel' },
        { onPress: () => reset.mutate(), style: 'destructive', text: 'Reset' },
      ],
    )
  }

  return (
    <View style={{ gap: 14 }}>
      <View style={{ borderRadius: radius.card, gap: 12, overflow: 'hidden', padding: 20 }}>
        <Gradient glow name="cta" radius={radius.card} />
        <Eyebrow label="Paper portfolio · virtual" onDark />
        <T accessibilityLabel={`Equity ${microUsd(portfolio.equity_micro_usd)}`} variant="price" tone="#fff">
          {microUsd(portfolio.equity_micro_usd)}
        </T>
        <T variant="small" tone={color.onDark}>
          {`${signedMicroUsd(pnl)} since the ${microUsd(portfolio.starting_cash_micro_usd, 0)} start`}
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
          <Stat dark label="Cash" value={microUsd(portfolio.cash_micro_usd)} />
          <Stat dark label="Realised" value={signedMicroUsd(portfolio.realized_pnl_micro_usd)} />
          <Stat dark label="Fees paid" value={microUsd(portfolio.fees_paid_micro_usd)} />
        </View>
        <T variant="micro" tone={color.onDarkSoft}>
          {`Equity is marked at the last usable hourly close. As of ${utcShort(portfolio.as_of_ts)} UTC.`}
        </T>
      </View>

      {reset.isError ? (
        <Notice body={plainApiError(reset.error)} icon="circle-alert" title="Could not reset" tone="warning" />
      ) : null}

      {orders.length ? (
        orders.map((o) => <OrderRow key={o.id} order={o} waiting={waiting} />)
      ) : (
        <Card>
          <T variant="cardTitle">No paper trades yet.</T>
          <T variant="body">
            Open a signal on Discover and use &ldquo;Paper trade this plan&rdquo;. It stays pending until the next
            hourly bar opens.
          </T>
          <Button icon="compass" label="Browse signals" onPress={() => router.push('/discover')} variant="light" />
        </Card>
      )}

      {!orders.length ? <HowItMoves /> : null}

      {/* Who is signed in, and Sign out, are in Profile (T-A5-12 item 23). */}
      <Card>
        <Button
          disabled={waiting > 0}
          icon="rotate-ccw"
          label={waiting > 0 ? `Reset portfolio · wait ${waiting}s` : 'Reset portfolio'}
          loading={reset.isPending}
          onPress={confirmReset}
          variant="light"
        />
        <T variant="micro">
          Paper trading is virtual: orders fill at the next hourly open plus modelled slippage, and fees are charged on
          both sides. Historical research, not financial advice.
        </T>
      </Card>
    </View>
  )
}

function Stat({ label, value, dark }: { label: string; value: string; dark?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <T style={{ fontSize: 10.5 }} tone={dark ? color.onDarkSoft : color.inkMuted} variant="eyebrow">
        {label}
      </T>
      <T tone={dark ? '#fff' : color.ink} variant="bodyStrong">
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
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' }}>
        <T accessibilityRole="header" variant="cardTitle">{`${o.direction === 'LONG' ? 'Long' : 'Short'} ${base}`}</T>
        {pnl !== null && pnl !== undefined ? (
          <T tone={pnl > 0 ? color.brand : pnl < 0 ? color.coralInk : color.ink} variant="bodyStrong">
            {signedMicroUsd(pnl)}
          </T>
        ) : null}
      </View>
      {origin ? <T variant="small">{`From: ${origin}`}</T> : null}
      <T tone={color.ink} variant="small">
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
      <T variant="micro">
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
          variant="light"
        />
      ) : null}
    </Card>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2, minWidth: '45%' }}>
      <T style={{ fontSize: 10.5 }} tone={color.inkMuted} variant="eyebrow">
        {label}
      </T>
      <T tone={color.ink} variant="small">
        {value}
      </T>
    </View>
  )
}
