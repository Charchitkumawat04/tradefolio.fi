import { router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { Alert, Pressable, View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import type { SignalRecord } from '@/features/data/api'
import type { FlowResult } from '@/features/paper/order-flow'
import { usePortfolio } from '@/features/paper/use-paper'
import { plainRuleName } from '@/features/signals/plain-names'
import { color, space } from '@/theme/tokens'
import { Field } from '@/ui/field'
import { Banner, Button, Icon, type IconName, Note } from '@/ui/primitives'
import { T } from '@/ui/text'

import { canPlace, type CheckOutcome, defaultChip, preTradeCheck, type RowState } from './check'
import { countToday } from './daily-count'
import { applyOrder, buildEntry } from './diary'
import { limitsForToday, pct1, planFigures } from './plan'
import { useJourney } from './seams'
import {
  addEntry,
  currentPlan,
  getDiscipline,
  markPlanOffered,
  newEntryId,
  recordOrders,
  removeEntry,
  rollDay,
  updateEntry,
} from './store'
import { UNREADABLE_TITLE, UnreadableNotice } from './store-gate'
import { useDiaryAccess } from './use-access'
import { useDisciplineNow } from './use-discipline'

// The pre-trade check inside the paper order card (T-PD-01 P2, PLAN_DIARY.md part (c)), and the diary entry every
// paper trade placed from the card gets (P3). The card itself (features/paper/paper-order-card.tsx) only calls this.

const ROW_ICON: Record<RowState, { icon: IconName; tone: string; words: string }> = {
  hard: { icon: 'octagon-x', tone: color.down, words: 'Past a hard limit.' },
  mismatch: { icon: 'triangle-alert', tone: color.warn, words: 'Does not match.' },
  pass: { icon: 'circle-check', tone: color.up, words: 'Passes.' },
}

/** The chip selected first: the largest one not above the plan's position size ((c).2); $500 without a plan. */
export function initialChip(): number {
  const v = currentPlan(getDiscipline())
  return defaultChip(v ? planFigures(v.plan).positionUsd : null)
}

export const COUNT_UNTRUSTED_TITLE = "Could not check today's trades"
export const COUNT_UNTRUSTED_BODY =
  "Your daily limit needs a fresh list of your paper orders. Nothing was sent. Check your connection."

/** The clock at the tap (an event, not a render). */
const clock = () => Math.floor(Date.now() / 1000)

const assetOf = (s: SignalRecord) => (s.market_id.split('-')[0] ?? 'SOL') as 'SOL' | 'BTC' | 'ETH'

export interface PlanCheck {
  /** A plan is saved and the plan is open to this user: the card shows the check. */
  active: boolean
  /** The rows, the rules and the reason, between the chips and the card's paragraph. */
  block: ReactNode
  /** The one-time offer above the card when no plan is saved ((c).7). */
  offer: ReactNode
  /** The banner of a hard limit, above the button. */
  banner: ReactNode
  /** Button props for the check's outcome, given the card's own label. */
  button: (label: string) => { label: string; variant: 'primary' | 'secondary'; disabled: boolean }
  /** The line under the button. */
  line: ReactNode
  /** The line after an order is placed: how the diary records it ((c).6). */
  after: ReactNode
  /** Run the check again at the tap, write the diary entry, then send with `send`. */
  onPress: (send: () => Promise<FlowResult>) => void
}

export function usePlanCheck(signal: SignalRecord, sizeUsd: number): PlanCheck {
  const access = useDiaryAccess()
  const s = useDisciplineNow()
  const portfolio = usePortfolio()
  const journey = useJourney()
  const { session } = useSignedIn()
  const [ticked, setTicked] = useState<string[]>([])
  const [reasoning, setReasoning] = useState('')
  const [reasonTouched, setReasonTouched] = useState(false)
  const [last, setLast] = useState<{ entryId: string; text: string } | null>(null)
  const [countFailed, setCountFailed] = useState(false)

  const planV = access === 'open' ? s.plan : null
  const asset = assetOf(signal)
  const outcome: CheckOutcome | null =
    planV && s.limits
      ? preTradeCheck({
          asset,
          limits: s.limits,
          nowSec: s.now,
          plan: planV.plan,
          sizeUsd,
          stopPct: signal.sl_pct ?? 0,
          tickedRuleIds: ticked,
          tradesToday: s.tradesToday,
          tz: s.tz,
        })
      : null
  const reasonMissing = reasoning.trim().length === 0

  async function place(send: () => Promise<FlowResult>, confirmedBreak: boolean) {
    const now = clock()
    let fresh: CheckOutcome | null = null
    if (planV) {
      // Again at the tap, with a fresh clock and a fresh count, exactly as eligibility is (c).3. T-PD-08 A4: by wallet
      // and distinct order id across journeys, in today's fixed window, and only if a server list was read today.
      const latest = await portfolio.refetch().catch(() => null)
      if (latest?.isSuccess && latest.data) recordOrders(latest.data.orders, Math.floor(latest.dataUpdatedAt / 1000))
      const st = getDiscipline()
      const day = rollDay(now, s.tz)
      const counted = countToday(day, st.ledger, st.diary, st.wallet ?? '')
      if (!counted.trusted) {
        setCountFailed(true)
        return
      }
      setCountFailed(false)
      const count = counted.count
      const limits = limitsForToday(st.versions, now, s.tz, day.start)
      if (!limits) return
      fresh = preTradeCheck({
        asset,
        limits,
        nowSec: now,
        plan: planV.plan,
        sizeUsd,
        stopPct: signal.sl_pct ?? 0,
        tickedRuleIds: ticked,
        tradesToday: count,
        tz: s.tz,
      })
      if (!canPlace(fresh, { confirmedBreak, reasoning })) return
    }
    const id = newEntryId()
    addEntry(
      buildEntry({
        claim: plainRuleName(signal),
        confirmedBreak: confirmedBreak && !!fresh && fresh.outcome === 'breaks',
        id,
        journey,
        nowSec: now,
        planVersion: planV?.version ?? null,
        reasoning,
        rows: fresh?.rows ?? [],
        rules: fresh?.rules ?? [],
        signal,
        sizeUsd,
        wallet: session?.address ?? '',
      }),
    )
    let r: FlowResult
    try {
      r = await send()
    } catch {
      removeEntry(id)
      return
    }
    if (r.kind === 'placed') {
      const e = getDiscipline().diary.find((x) => x.id === id)
      if (e) updateEntry(id, applyOrder(e, r.order))
    } else if (r.kind === 'unknown') {
      updateEntry(id, { key: r.pending.key, state: 'unknown' })
    } else {
      // Refused or not sent: nothing is written and today's count does not rise ((c).6).
      removeEntry(id)
      return
    }
    if (planV && fresh) {
      const list = fresh.breakList
      setLast({
        entryId: id,
        text: list ? `In your diary as: Broke the plan (${list}).` : 'In your diary as: Followed the plan.',
      })
      setTicked([])
      setReasoning('')
      setReasonTouched(false)
    } else {
      setLast({ entryId: id, text: 'In your diary as: No plan at the time.' })
    }
  }

  const offer =
    !s.plan && !s.planOffered ? (
      <Note
        action={
          <View style={{ alignItems: 'flex-start', gap: space[1] }}>
            <Button
              label="Write my plan"
              onPress={() => {
                markPlanOffered()
                router.push('/diary/plan')
              }}
            />
            <Button label="Not now" onPress={markPlanOffered} variant="text" />
          </View>
        }
        title="Hold your trades to a plan"
      >
        Write your size, your stop and your daily limit once. Each paper trade is then checked against them.
      </Note>
    ) : null

  const after = last ? (
    <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      <T style={{ flexShrink: 1 }} tone={color.ink2} variant="note">
        {last.text}
      </T>
      <Button
        label="Open entry"
        onPress={() => router.push({ params: { id: last.entryId }, pathname: '/diary/entry/[id]' })}
        variant="text"
      />
    </View>
  ) : null

  if (access === 'open' && s.status !== 'ready') {
    // T-PD-08 A2: a plan that is loading or cannot be read is never "no plan". Nothing is sent until it is read.
    return {
      active: false,
      after,
      banner: s.status === 'unreadable' ? <UnreadableNotice /> : null,
      block: null,
      button: (label) => ({ disabled: true, label, variant: 'primary' }),
      line: (
        <T style={{ textAlign: 'center' }} variant="meta">
          {s.status === 'unreadable' ? UNREADABLE_TITLE : 'Reading your plan…'}
        </T>
      ),
      offer: null,
      onPress: () => undefined,
    }
  }

  if (!planV || !outcome) {
    return {
      active: false,
      after,
      banner: null,
      block: null,
      button: (label) => ({ disabled: false, label, variant: 'primary' }),
      line: null,
      offer,
      onPress: (send) => void place(send, false),
    }
  }

  const p = planV.plan
  const sl = signal.sl_pct ?? 0
  const tp = signal.tp_pct ?? 0
  const stopDiffers =
    signal.sl_pct !== undefined &&
    signal.tp_pct !== undefined &&
    p.stopLossPct !== null &&
    p.takeProfitPct !== null &&
    (Math.round(p.stopLossPct * 100) !== Math.round(sl * 10_000) ||
      Math.round(p.takeProfitPct * 100) !== Math.round(tp * 10_000))

  const block = (
    <View style={{ gap: space[3] }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
        <T accessibilityRole="header" variant="noteStrong">
          Check against my plan
        </T>
        <Button label="My plan" onPress={() => router.push('/diary/plan')} variant="text" />
      </View>
      {outcome.rows.map((r) => (
        <View key={r.id}>
          <View
            accessibilityLabel={`${ROW_ICON[r.state].words} ${r.name}. ${r.text}`}
            accessible
            style={{ flexDirection: 'row', gap: space[2] }}
          >
            <View style={{ paddingTop: 1 }}>
              <Icon name={ROW_ICON[r.state].icon} size={18} tone={ROW_ICON[r.state].tone} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="noteStrong">{r.name}</T>
              <T tone={color.ink2} variant="note">
                {r.text}
              </T>
            </View>
          </View>
          {r.id === 'loss' && stopDiffers ? (
            <T style={{ marginLeft: 26, marginTop: 4 }} variant="meta">
              {`This signal's stop is ${pct1(sl * 100)} and its target ${pct1(tp * 100)}. Your plan says ${pct1(p.stopLossPct!)} and ${pct1(p.takeProfitPct!)}. The paper order uses the signal's.`}
            </T>
          ) : null}
        </View>
      ))}
      {outcome.rules.length > 0 ? (
        <View style={{ gap: space[1] }}>
          <T variant="noteStrong">My rules</T>
          <T variant="meta">Tick each rule this trade follows.</T>
          {outcome.rules.map((r) => (
            <Pressable
              accessibilityLabel={r.text}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: r.ticked }}
              key={r.id}
              onPress={() => setTicked((t) => (t.includes(r.id) ? t.filter((x) => x !== r.id) : [...t, r.id]))}
              style={{ alignItems: 'center', flexDirection: 'row', gap: space[3], minHeight: 48 }}
            >
              <Icon
                name={r.ticked ? 'square-check-big' : 'square'}
                size={22}
                tone={r.ticked ? color.brand : color.lineStrong}
              />
              <T style={{ flex: 1 }} variant="body">
                {r.text}
              </T>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Field
        accessibilityLabel="Why this trade?"
        counterFrom={120}
        error={reasonTouched && reasonMissing ? 'Write one line before you place the order.' : null}
        label="Why this trade?"
        maxLength={140}
        multiline
        onBlur={() => setReasonTouched(true)}
        onChangeText={setReasoning}
        placeholder="What you see now, in one line."
        value={reasoning}
      />
    </View>
  )

  // T-PD-08 A4: no checked order goes out on a count that cannot be trusted.
  const countUntrusted = !s.countTrusted || countFailed
  const banner = countUntrusted ? (
    <Banner
      action={<Button label="Try again" onPress={() => void portfolio.refetch()} variant="text" />}
      body={COUNT_UNTRUSTED_BODY}
      kind="warning"
      title={COUNT_UNTRUSTED_TITLE}
    />
  ) : outcome.hardBanner ? (
    <Banner body={outcome.hardBanner.body} kind="error" title={outcome.hardBanner.title} />
  ) : null

  return {
    active: true,
    after,
    banner,
    block,
    button: (label) =>
      outcome.outcome === 'breaks'
        ? { disabled: reasonMissing || countUntrusted, label: 'This breaks my plan', variant: 'secondary' }
        : { disabled: outcome.outcome === 'hard' || reasonMissing || countUntrusted, label, variant: 'primary' },
    line: outcome.line ? (
      <T style={{ textAlign: 'center' }} variant="meta">
        {outcome.line}
      </T>
    ) : null,
    offer,
    onPress: (send) => {
      if (reasonMissing) {
        setReasonTouched(true)
        return
      }
      if (outcome.outcome === 'breaks') {
        Alert.alert('Place a trade that breaks your plan?', outcome.alertBody, [
          { style: 'cancel', text: 'Go back' },
          { onPress: () => void place(send, true), text: 'Place it anyway' },
        ])
        return
      }
      void place(send, false)
    },
  }
}
