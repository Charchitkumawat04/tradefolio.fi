import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { SignInPanel, useSignedIn } from '@/features/auth/sign-in-panel'
import { SetCapitalButton, useNeedsCapital } from '@/features/capital/set-capital'
import { MARKET_IDS } from '@/features/data/api'
import { toChartCandles } from '@/features/charts/tv/overlays'
import { type ChartPayload, TvChart } from '@/features/charts/tv/tv-chart'
import { useCandles } from '@/features/data/hooks'
import { usePlanCheck } from '@/features/discipline/order-check'
import { ownIdeaSubject } from '@/features/discipline/subject'
import { useDiaryAccess } from '@/features/discipline/use-access'
import { useDisciplineNow } from '@/features/discipline/use-discipline'
import { OrderResultNotice, PendingOrderNotice } from '@/features/paper/order-result'
import {
  levelsLine,
  OWN_IDEA_NOTICE,
  type OwnAsset,
  ownIdeaDefaults,
  parseHours,
  parsePct,
} from '@/features/paper/own-idea'
import { hasActiveOrder, priceMicro } from '@/features/paper/paper-format'
import { openLabel, parseLeverage, parseMargin, positionLabel, readout, type Side, STOP_BEYOND, ticketLevels, validateTicket } from '@/features/paper/ticket'
import { LeverageField, MarginField, ReadoutRows, SideSwitch, TicketNotice } from '@/features/paper/ticket-form'
import { useCooldownSeconds, usePendingOrder, usePlaceOwnIdea, usePortfolio } from '@/features/paper/use-paper'
import { Field } from '@/ui/field'
import { space } from '@/theme/tokens'
import { Card, CARD_GAP, SectionHeader } from '@/ui/kit'
import { Button, Notice, Screen, Section, Segmented, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

const ASSETS: OwnAsset[] = ['SOL', 'BTC', 'ETH']

/**
 * T-PD-16: "New paper trade", from the user's own idea. T-PD-28 A: in the common futures-ticket order (market, chart,
 * ticket): long or short, leverage 1× to 125× (typed, with quick buttons), a margin from the paper balance, stop, target
 * and time limit, with a live read-out. Virtual. The tap goes through the same plan check (at the position size, so the
 * loss at the stop is the real one), diary entry, idempotency key and order flow as a signal order, with `setup_id: null`.
 */
export function NewTradeScreen() {
  const { session, signedIn } = useSignedIn()
  const needsCapital = useNeedsCapital()
  if (!signedIn) {
    return (
      <Screen>
        <SignInPanel why="Sign in to save virtual trades. Setting up a new paper portfolio costs a Solana network fee." />
      </Screen>
    )
  }
  if (needsCapital) {
    return (
      <Screen>
        <Section>
          <T accessibilityRole="header" variant="bodyStrong">
            New paper trade
          </T>
          <T variant="meta">
            Choose your paper capital once before your first paper order. Solana charges a network fee in SOL for it.
          </T>
          <SetCapitalButton />
        </Section>
      </Screen>
    )
  }
  return <NewTradeForm wallet={session?.address ?? null} />
}

function NewTradeForm({ wallet }: { wallet: string | null }) {
  const access = useDiaryAccess()
  const d = useDisciplineNow()
  // The plan's defaults only with access (as the size chip, T-PD-08 A7).
  const plan = access === 'open' ? (d.plan?.plan ?? null) : null
  // Phone finding: the plan can load after the first render, so each field follows the plan's default until the user
  // changes it (it opened on SOL with an empty stop when the plan allowed only BTC).
  const defaults = ownIdeaDefaults(plan)
  const [assetPick, setAsset] = useState<OwnAsset | null>(null)
  const [side, setSide] = useState<Side>('long')
  const [leverageText, setLeverage] = useState('1')
  const [marginText, setMargin] = useState('')
  const [stopText, setStop] = useState<string | null>(null)
  const [targetText, setTarget] = useState<string | null>(null)
  const [hoursText, setHours] = useState<string | null>(null)
  const asset = assetPick ?? defaults.asset
  const stop = stopText ?? defaults.stop
  const target = targetText ?? defaults.target
  const hours = hoursText ?? defaults.hours
  const [touched, setTouched] = useState(false)

  const marketId = MARKET_IDS[asset]
  const candles = useCandles(marketId, 500)
  const close = candles.data?.candles.at(-1)?.c ?? null
  const portfolio = usePortfolio()
  const cash = portfolio.data?.cash_micro_usd ?? null

  const leverage = parseLeverage(leverageText)
  const margin = parseMargin(marginText)
  const sl = parsePct(stop)
  const tp = parsePct(target)
  const lev = leverage ?? 1
  const levels = close === null || sl === null || tp === null ? null : ticketLevels(close, side, sl, tp)
  const r = readout({ closeMicro: close, leverage: lev, marginUsd: margin, side, slPct: sl })
  const form = validateTicket({ asset, cashMicro: cash, hours, leverage: leverageText, margin: marginText, side, stop, target })

  const pending = usePendingOrder(wallet)
  const waiting = useCooldownSeconds(wallet)
  const place = usePlaceOwnIdea()
  // The plan check runs at the position size (margin × leverage): its loss at the stop is the position's.
  const positionUsd = (margin ?? 0) * lev
  const check = usePlanCheck(
    {
      ...ownIdeaSubject({ market_id: marketId, sl_pct: sl ?? undefined, tp_pct: tp ?? undefined }),
      leverage: lev,
      side,
    },
    positionUsd,
  )

  // After placing: the Paper portfolio, where the pending order shows.
  const placed = place.data?.kind === 'placed'
  useEffect(() => {
    if (placed) router.dismissTo({ params: { view: 'portfolio' }, pathname: '/play' })
  }, [placed])

  const slPrice = levels?.sl_price ?? null
  const tpPrice = levels?.tp_price ?? null
  const series = candles.data?.candles
  // No manual memo: the React Compiler memoizes this, and TvChart sends only a changed payload.
  const last = series?.at(-1)?.c ?? null
  const chart: ChartPayload | null =
    !series?.length || last === null
      ? null
      : {
      candles: toChartCandles(series),
      plan:
        slPrice !== null && tpPrice !== null
          ? {
              lines: [
                { kind: 'target', price: tpPrice / 1e6, title: 'Target' },
                { kind: 'entry', price: last / 1e6, title: 'Last close' },
                { kind: 'stop', price: slPrice / 1e6, title: 'Stop' },
              ],
            }
          : null,
      visibleBars: 72,
    }

  const busy = portfolio.data ? hasActiveOrder(portfolio.data.orders) : false
  const blocked = busy || !!pending || pending === undefined || waiting > 0 || close === null
  const label = openLabel(side)
  const action = blocked
    ? {
        disabled: true,
        label: waiting > 0 ? `Wait ${waiting}s` : pending ? 'Check the waiting order first' : label,
        variant: 'primary' as const,
      }
    : check.button(label)
  // Shown as soon as it is true, before any send: a stop at or past liquidation, a margin over the balance, a leverage
  // outside 1–125. The rest after the first tap.
  const live = (f: string) =>
    !form.ok && form.field === f && (form.why === STOP_BEYOND || f === 'leverage' || (f === 'margin' && marginText !== ''))
  const err = (f: 'margin' | 'leverage' | 'stop' | 'target' | 'hours') =>
    !form.ok && form.field === f && (touched || live(f)) ? form.why : null

  function onPress() {
    setTouched(true)
    if (!form.ok || close === null) return
    const spec = form.spec
    check.onPress((o) => place.mutateAsync({ expectCloseMicro: close, key: o.key, spec }))
  }

  const away = side === 'long' ? 'below' : 'above'
  const toward = side === 'long' ? 'above' : 'below'
  return (
    <Screen surface="sunk">
      <View style={{ gap: CARD_GAP }}>
        {check.offer}
        <Segmented
          accessibilityLabel="Market"
          onChange={(k) => setAsset(k as OwnAsset)}
          options={ASSETS.map((a) => ({ key: a, label: a }))}
          value={asset}
        />
        {chart ? (
          <TvChart accessibilityLabel={`${asset} hourly candles with the stop and target`} height={240} hint={false} payload={chart} />
        ) : candles.isError ? (
          <T variant="meta">The chart could not be loaded.</T>
        ) : (
          <Skeleton height={240} />
        )}
        <SectionHeader text="Virtual money. Estimates from the last hourly close." title={`${asset} · ${positionLabel(side, lev)}`} />
        <Card gap={space[3]}>
          <SideSwitch onChange={setSide} side={side} />
          <LeverageField error={err('leverage')} onChange={setLeverage} text={leverageText} />
          <MarginField cashMicro={cash} error={err('margin')} onChange={setMargin} text={marginText} />
          <Field
            accessibilityLabel={`Stop, percent ${away} the entry`}
            error={err('stop')}
            helper={lev > 1 ? 'Required above 1×.' : null}
            keyboardType="decimal-pad"
            label="Stop"
            onChangeText={setStop}
            suffix="%"
            value={stop}
          />
          <Field
            accessibilityLabel={`Target, percent ${toward} the entry`}
            error={err('target')}
            keyboardType="decimal-pad"
            label="Target"
            onChangeText={setTarget}
            suffix="%"
            value={target}
          />
          <Field
            accessibilityLabel="Time limit in hours, 1 to 720"
            error={err('hours')}
            helper={parseHours(hours) === null ? '1 to 720 hours.' : null}
            keyboardType="number-pad"
            label="Time limit"
            onChangeText={setHours}
            suffix="hours"
            value={hours}
          />
        </Card>
        <Card>
          <ReadoutRows r={r} />
        </Card>
        <Card gap={space[3]}>
          {check.block}
          {close === null ? (
            <T variant="meta">{candles.isError ? 'The last hourly close could not be loaded.' : 'Loading the last hourly close…'}</T>
          ) : (
            <T variant="meta">{levelsLine(close)}</T>
          )}
          {levels ? (
            <T variant="noteStrong">{`Stop ${priceMicro(levels.sl_price)} · Target ${priceMicro(levels.tp_price)}`}</T>
          ) : null}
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
          <OrderResultNotice result={placed ? undefined : place.data} />
          {check.after}
          {blocked ? null : check.banner}
          <TicketNotice />
          <T variant="meta">{OWN_IDEA_NOTICE}</T>
          <Button
            disabled={action.disabled}
            icon="receipt"
            label={action.label}
            loading={place.isPending}
            onPress={onPress}
            variant={action.variant}
          />
          {blocked ? null : check.line}
        </Card>
      </View>
    </Screen>
  )
}
