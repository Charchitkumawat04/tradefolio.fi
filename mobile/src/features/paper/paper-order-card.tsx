import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { SignInPanel, useSignedIn } from '@/features/auth/sign-in-panel'
import type { Candle, SignalRecord } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { canPaperTrade, orderLevels } from '@/features/paper/order-plan'
import { hasActiveOrder, microUsd, ORDER_SIZES_USD, usdToMicro } from '@/features/paper/paper-format'
import { usePlaceOrder, usePortfolio } from '@/features/paper/use-paper'
import { color } from '@/theme/tokens'
import { Button, Card, Chip, Icon, Notice } from '@/ui/primitives'
import { T } from '@/ui/text'

/** "Paper trade this plan": virtual only, 1×, long. Needs a signed-in wallet; says what will happen before it happens. */
export function PaperOrderCard({
  signal,
  candles,
  nowSec,
}: {
  signal: SignalRecord
  candles: Candle[] | undefined
  nowSec: number
}) {
  const { signedIn } = useSignedIn()
  const portfolio = usePortfolio()
  const place = usePlaceOrder()
  const [sizeUsd, setSizeUsd] = useState<number>(500)
  const check = canPaperTrade(signal, nowSec)
  const last = candles?.at(-1)

  if (!check.ok) {
    return (
      <Card>
        <T accessibilityRole="header" variant="bodyStrong">
          Paper trade this plan
        </T>
        <T variant="small">{check.why}</T>
      </Card>
    )
  }

  if (!signedIn) {
    return <SignInPanel why="To place a paper trade from this plan, sign in so it is saved to your wallet address." />
  }

  const busy = portfolio.data ? hasActiveOrder(portfolio.data.orders) : false
  const placed = place.data

  function submit() {
    if (!last || !signal.sl_pct || !signal.tp_pct) return
    const lv = orderLevels(last.c, signal.sl_pct, signal.tp_pct)
    place.mutate({
      direction: 'LONG',
      horizon_bars: signal.horizon_bars,
      leverage: 1,
      market_id: signal.market_id,
      notional_micro_usd: usdToMicro(sizeUsd),
      setup_id: signal.setup_id ?? null,
      sl_price: lv.sl_price,
      tp_price: lv.tp_price,
    })
  }

  return (
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <Icon name="receipt" size={18} tone={color.brand} />
        <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
          Paper trade this plan
        </T>
      </View>
      <T variant="small">
        Virtual money only. The order stays pending until the next hourly bar opens, then fills at that open plus
        modelled slippage, with fees on both sides. Stop and target are this plan&apos;s percentages applied to the
        latest close. 1×, long.
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ORDER_SIZES_USD.map((v) => (
          <Chip
            accessibilityLabel={`${microUsd(usdToMicro(v), 0)} virtual`}
            key={v}
            label={microUsd(usdToMicro(v), 0)}
            onPress={() => setSizeUsd(v)}
            selected={sizeUsd === v}
          />
        ))}
      </View>
      {busy ? (
        <Notice
          body="Close or cancel it in Play first. One paper position at a time."
          icon="info"
          title="You already have a paper order open"
        />
      ) : null}
      {place.isError ? (
        <Notice body={plainApiError(place.error)} icon="circle-alert" title="Order not placed" tone="warning" />
      ) : null}
      {placed ? (
        <Notice
          action={
            <Button
              label="See it in Play"
              onPress={() => router.push({ params: { view: 'portfolio' }, pathname: '/play' })}
              variant="light"
            />
          }
          body="It is pending until the next hourly open. You can cancel it in Play before then."
          icon="circle-check"
          title="Paper order placed"
        />
      ) : null}
      <Button
        disabled={busy || !last}
        icon="receipt"
        label={`Place paper order · ${microUsd(usdToMicro(sizeUsd), 0)}`}
        loading={place.isPending}
        onPress={submit}
        variant="primary"
      />
      {!last ? <T variant="micro">Waiting for the latest candle before an order can be priced.</T> : null}
    </Card>
  )
}
