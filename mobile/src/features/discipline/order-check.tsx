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

import {
  canPlace,
  type CheckOutcome,
  defaultChip,
  exitDifferences,
  preTradeCheck,
  type RowState,
  tradesToday,
} from './check'
import { applyOrder, buildEntry } from './diary'
import { planFigures } from './plan'
import { useJourney } from './seams'
import { addEntry, currentPlan, getDiscipline, markPlanOffered, newEntryId, removeEntry, updateEntry } from './store'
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
  const position = v ? planFigures(v.plan).positionMicro : null
  return defaultChip(position === null ? null : position / 1_000_000)
}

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
  button: (label: string) => { label: string; variant: 'primary' | 'choice'; disabled: boolean }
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
      // Again at the tap, with a fresh clock and a fresh count, exactly as eligibility is (c).3.
      const latest = await portfolio.refetch().catch(() => null)
      const st = getDiscipline()
      const live = st.diary.filter(
        (e) => (e.state === 'placed' || e.state === 'unknown') && e.orderStatus !== 'CANCELLED',
      )
      const count = Math.max(
        tradesToday(now, s.tz, {
          orders: latest?.data?.orders ?? null,
          unconfirmedSendTimes: st.diary.filter((e) => e.state === 'unknown').map((e) => e.createdTs),
        }),
        tradesToday(now, s.tz, {
          diarySendTimes: live.map((e) => e.createdTs),
          orders: null,
          unconfirmedSendTimes: [],
        }),
      )
      const limits = s.limits!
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
        grade: signal.evidence_grade ?? null,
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
  const exitDiffs = exitDifferences(p, signal.sl_pct, signal.tp_pct)

  const block = (
    <View style={{ gap: space[3] }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <T accessibilityRole="header" style={{ flexShrink: 1 }} variant="noteStrong">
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
          {r.id === 'loss' && exitDiffs.length > 0 ? (
            <T style={{ marginLeft: 26, marginTop: 4 }} variant="meta">
              {`${exitDiffs.join(' ')} The paper order uses the signal's.`}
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
              accessibilityLabel={`Rule ${r.n}: ${r.text}`}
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
        accessibilityLabel="Why this trade? Required."
        counterFrom={120}
        error={reasonTouched && reasonMissing ? 'Add a reason to continue.' : null}
        label="Why this trade? (required)"
        maxLength={140}
        multiline
        onChangeText={setReasoning}
        value={reasoning}
      />
    </View>
  )

  const banner = outcome.hardBanner ? (
    <Banner body={outcome.hardBanner.body} kind="error" title={outcome.hardBanner.title} />
  ) : null

  return {
    active: true,
    after,
    banner,
    block,
    // The override is outlined so an enabled one never looks disabled; it still opens the explicit confirmation (B6).
    button: (label) =>
      outcome.outcome === 'breaks'
        ? { disabled: reasonMissing, label: 'Review plan break', variant: 'choice' }
        : { disabled: outcome.outcome === 'hard' || reasonMissing, label, variant: 'primary' },
    // Until the reason is written, the line says what is missing; then the outcome, announced (T-PD-08 B5).
    line: outcome.line ? (
      <T accessibilityLiveRegion="polite" style={{ textAlign: 'center' }} variant="meta">
        {reasonMissing ? 'Add a reason to continue.' : outcome.line}
      </T>
    ) : null,
    offer,
    onPress: (send) => {
      if (reasonMissing) {
        setReasonTouched(true)
        return
      }
      if (outcome.outcome === 'breaks') {
        Alert.alert(outcome.alertTitle, outcome.alertBody, [
          { style: 'cancel', text: 'Go back' },
          { onPress: () => void place(send, true), text: 'Place it anyway' },
        ])
        return
      }
      void place(send, false)
    },
  }
}
