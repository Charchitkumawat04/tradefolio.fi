import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { SignInPanel, useSignedIn } from '@/features/auth/sign-in-panel'
import { SetCapitalButton, useNeedsCapital } from '@/features/capital/set-capital'
import { MARKET_IDS } from '@/features/data/api'
import { useCandles } from '@/features/data/hooks'
import { useOrderSize, usePlanCheck } from '@/features/discipline/order-check'
import { ownIdeaSubject } from '@/features/discipline/subject'
import { useDiaryAccess } from '@/features/discipline/use-access'
import { useDisciplineNow } from '@/features/discipline/use-discipline'
import { OrderResultNotice, PendingOrderNotice } from '@/features/paper/order-result'
import {
  levelsLine,
  OWN_IDEA_NOTICE,
  OWN_IDEA_SUMMARY,
  type OwnAsset,
  ownIdeaDefaults,
  ownIdeaPreview,
  parseHours,
  parsePct,
  validateOwnIdea,
} from '@/features/paper/own-idea'
import { hasActiveOrder, microUsd, ORDER_SIZES_USD, priceMicro, usdToMicro } from '@/features/paper/paper-format'
import { useCooldownSeconds, usePendingOrder, usePlaceOwnIdea, usePortfolio } from '@/features/paper/use-paper'
import { Field } from '@/ui/field'
import { Button, Chip, Notice, Screen, Section, Segmented } from '@/ui/primitives'
import { T } from '@/ui/text'

const ASSETS: OwnAsset[] = ['SOL', 'BTC', 'ETH']

/**
 * T-PD-16: "New paper trade", from the user's own idea, when no signal is live. Long 1×, virtual. The tap goes through
 * the same plan check, diary entry, idempotency key and order flow as a signal order, with `setup_id: null`.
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
  const [stopText, setStop] = useState<string | null>(null)
  const [targetText, setTarget] = useState<string | null>(null)
  const [hoursText, setHours] = useState<string | null>(null)
  const asset = assetPick ?? defaults.asset
  const stop = stopText ?? defaults.stop
  const target = targetText ?? defaults.target
  const hours = hoursText ?? defaults.hours
  const [touched, setTouched] = useState(false)
  const [sizeUsd, setSizeUsd] = useOrderSize()

  const marketId = MARKET_IDS[asset]
  const candles = useCandles(marketId, 5)
  const close = candles.data?.candles.at(-1)?.c ?? null
  const sl = parsePct(stop)
  const tp = parsePct(target)
  const preview = ownIdeaPreview(close, sl, tp)
  const form = validateOwnIdea({ asset, hours, sizeUsd, stop, target })

  const portfolio = usePortfolio()
  const pending = usePendingOrder(wallet)
  const waiting = useCooldownSeconds(wallet)
  const place = usePlaceOwnIdea()
  const check = usePlanCheck(ownIdeaSubject({ market_id: marketId, sl_pct: sl ?? undefined, tp_pct: tp ?? undefined }), sizeUsd)

  // After placing: the Paper portfolio, where the pending order shows.
  const placed = place.data?.kind === 'placed'
  useEffect(() => {
    if (placed) router.dismissTo({ params: { view: 'portfolio' }, pathname: '/play' })
  }, [placed])

  const busy = portfolio.data ? hasActiveOrder(portfolio.data.orders) : false
  const blocked = busy || !!pending || pending === undefined || waiting > 0 || close === null
  const label = 'Place paper trade'
  const action = blocked
    ? {
        disabled: true,
        label: waiting > 0 ? `Wait ${waiting}s` : pending ? 'Check the waiting order first' : label,
        variant: 'primary' as const,
      }
    : check.button(label)
  const err = (f: 'stop' | 'target' | 'hours') => (touched && !form.ok && form.field === f ? form.why : null)

  function onPress() {
    setTouched(true)
    if (!form.ok || close === null) return
    const spec = form.spec
    check.onPress((o) => place.mutateAsync({ expectCloseMicro: close, key: o.key, spec }))
  }

  return (
    <Screen>
      <View style={{ gap: 14 }}>
        {check.offer}
        <Section>
          <T accessibilityRole="header" variant="bodyStrong">
            Market
          </T>
          <Segmented
            accessibilityLabel="Market"
            onChange={(k) => setAsset(k as OwnAsset)}
            options={ASSETS.map((a) => ({ key: a, label: a }))}
            value={asset}
          />
          <T variant="noteStrong">Long, 1×</T>
          <T variant="noteStrong">Size (virtual)</T>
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
          <Field
            accessibilityLabel="Stop, percent below the entry"
            error={err('stop')}
            keyboardType="decimal-pad"
            label="Stop"
            onChangeText={setStop}
            suffix="%"
            value={stop}
          />
          <Field
            accessibilityLabel="Target, percent above the entry"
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
        </Section>

        <Section>
          {check.block}
          {OWN_IDEA_SUMMARY.map((line) => (
            <T key={line} variant="meta">
              {line}
            </T>
          ))}
          {close === null ? (
            <T variant="meta">{candles.isError ? 'The last hourly close could not be loaded.' : 'Loading the last hourly close…'}</T>
          ) : (
            <T variant="meta">{levelsLine(close)}</T>
          )}
          {preview ? (
            <T variant="noteStrong">{`Stop ${priceMicro(preview.sl_price)} · Target ${priceMicro(preview.tp_price)}`}</T>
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
          <T variant="noteStrong">{OWN_IDEA_NOTICE}</T>
          <Button
            disabled={action.disabled}
            icon="receipt"
            label={action.label}
            loading={place.isPending}
            onPress={onPress}
            variant={action.variant}
          />
          {blocked ? null : check.line}
        </Section>
      </View>
    </Screen>
  )
}
