import { router, useFocusEffect } from 'expo-router'
import { type ReactNode, useCallback, useState, useSyncExternalStore } from 'react'
import { Alert, Pressable, View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import { sessionStore } from '@/features/auth/session-store'

import type { FlowResult } from '@/features/paper/order-flow'
import { newIdempotencyKey } from '@/features/paper/paper-format'
import { usePortfolio } from '@/features/paper/use-paper'

import { color, space } from '@/theme/tokens'
import { Field } from '@/ui/field'
import { Banner, Button, Icon, type IconName, Note } from '@/ui/primitives'
import { T } from '@/ui/text'

import { keepTapState, showPlanOffer, startingChip } from './access-view'
import { type CheckOutcome, exitDifferences, preTradeCheck, type RowState } from './check'
import { countToday } from './daily-count'
import { applyOrder, buildEntry } from './diary'
import { deviceTz, limitsForToday } from './plan'
import { useJourney, useJourneyAtTap } from './seams'
import { formKey, guardedSend, type Recheck, type SeenAtTap, type SendAccess, sendLock } from './send-guard'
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
import { useDiaryAccess, useSendAccess } from './use-access'
import type { TradeSubject } from './subject'
import { useDisciplineNow } from './use-discipline'

// The pre-trade check inside the paper order card (T-PD-01 P2, PLAN_DIARY.md part (c)), and the diary entry every
// paper trade placed from the card gets (P3). The card itself (features/paper/paper-order-card.tsx) only calls this.

/** The stop the check measures: the signal's (0 if it has none, as before), or the user's own, null until entered. */
const stopOf = (s: TradeSubject): number | null => (s.own ? (s.sl_pct ?? null) : (s.sl_pct ?? 0))

const ROW_ICON: Record<RowState, { icon: IconName; tone: string; words: string }> = {
  hard: { icon: 'octagon-x', tone: color.down, words: 'Past a hard limit.' },
  mismatch: { icon: 'triangle-alert', tone: color.warn, words: 'Does not match.' },
  pass: { icon: 'circle-check', tone: color.up, words: 'Passes.' },
}

/**
 * The order size chip. First selected: the largest one not above the plan's position size ((c).2), $500 without a
 * plan. T-PD-08 A7: from the plan only with access, and back to the default when access is lost.
 */
export function useOrderSize(): [number, (usd: number) => void] {
  const access = useDiaryAccess()
  const open = access === 'open'
  const [chip, setChip] = useState(() => ({ open, size: startingChip(access, currentPlan(getDiscipline())) }))
  const size = chip.open === open ? chip.size : startingChip(access, currentPlan(getDiscipline()))
  return [size, (usd: number) => setChip({ open, size: usd })]
}

export const COUNT_UNTRUSTED_TITLE = "Could not check today's trades"
export const COUNT_UNTRUSTED_BODY =
  "Your daily limit needs a fresh list of your paper orders. Nothing was sent. Check your connection."

export const ACCESS_PAUSED_TITLE = 'Could not confirm your access to the plan'
export const ACCESS_PAUSED_BODY =
  'Paper trades are checked against your plan while your 30 days are active. Nothing is sent until this is confirmed.'

/** The clock at the tap (an event, not a render). */
const clock = () => Math.floor(Date.now() / 1000)

const assetOf = (marketId: string) => (marketId.split('-')[0] ?? 'SOL') as 'SOL' | 'BTC' | 'ETH'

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
  /**
   * The tap. Takes the one send lock (a second tap does nothing), runs the check again on fresh values inside it, writes
   * the diary entry, then sends with `send` and exactly the inputs that were checked (T-PD-08 A3).
   */
  onPress: (send: (order: CheckedOrder) => Promise<FlowResult>) => void
}

/** What goes to the order flow: exactly the inputs that were checked (T-PD-08 A3). */
export interface CheckedOrder {
  signalId: string
  sizeUsd: number
  expect: { sl_pct?: number; tp_pct?: number }
  /** T-PD-08 A6: the idempotency key, already saved in the diary entry before the POST. */
  key: string
  /** T-PD-30: the plan's loss limit the check used, whole dollars; the server holds the order to it. */
  maxLossUsd?: number
}

interface FormState {
  key: string
  ticked: string[]
  reasoning: string
  touched: boolean
}
const blankForm = (key: string): FormState => ({ key, reasoning: '', ticked: [], touched: false })

export function usePlanCheck(signal: TradeSubject, sizeUsd: number): PlanCheck {
  const access = useDiaryAccess()
  const s = useDisciplineNow()
  const portfolio = usePortfolio()
  const journey = useJourney()
  const journeyAtTap = useJourneyAtTap()
  const { session } = useSignedIn()
  const wallet = session?.address ?? ''
  const busy = useSyncExternalStore(sendLock.subscribe, sendLock.busy, sendLock.busy)

  const planV = access === 'open' ? s.plan : null
  // T-PD-08 A3: the ticks and the reason belong to this signal, plan version, journey and account; a change of any of
  // them clears them. What the screen said after a tap belongs to this wallet and signal.
  const key = formKey({ journey, planVersion: planV?.version ?? null, signalId: signal.id, wallet })
  const [form, setForm] = useState<FormState>(() => blankForm(key))
  const f = form.key === key ? form : blankForm(key)
  const ticked = f.ticked
  const reasoning = f.reasoning
  const reasonTouched = f.touched
  const setTicked = (next: (t: string[]) => string[]) => setForm({ ...f, ticked: next(f.ticked) })
  const setReasoning = (reasoning: string) => setForm({ ...f, reasoning })
  const setReasonTouched = (touched: boolean) => setForm({ ...f, touched })
  const [lastState, setLast] = useState<{ wallet: string; entryId: string; text: string } | null>(null)
  const last = lastState?.wallet === wallet ? lastState : null
  const noticeKey = `${wallet}|${signal.id}`
  const [noticeState, setNotice] = useState<{ key: string; title: string; lines: string[] } | null>(null)
  const notice = noticeState?.key === noticeKey ? noticeState : null
  // T-PD-08 A7: when access is lost (or the account, journey, plan version or signal changes), the ticks, the reason,
  // the last result line and any notice are dropped, so nothing from the plan stays on screen.
  const [tapSeen, setTapSeen] = useState({ access, key })
  if (!keepTapState(tapSeen, { access, key })) {
    setTapSeen({ access, key })
    setForm(blankForm(key))
    setLast(null)
    setNotice(null)
  } else if (tapSeen.access !== access) {
    setTapSeen({ access, key })
  }

  // T-PD-08 A5: access still loading or unreadable pauses the send; only a confirmed "no subscription" is unchecked.
  const access2 = useSendAccess()
  const sendAccess: SendAccess = access2.now
  // T-PD-08 A7: access is read again from the backend each time the screen comes into focus (and at the tap, A5).
  const refreshAccess = access2.refresh
  useFocusEffect(
    useCallback(() => {
      refreshAccess()
    }, [refreshAccess]),
  )
  const asset = assetOf(signal.market_id)
  const outcome: CheckOutcome | null =
    planV && s.limits
      ? preTradeCheck({
          asset,
          limits: s.limits,
          nowSec: s.now,
          plan: planV.plan,
          sizeUsd,
          own: signal.own,
          leverage: signal.leverage,
          side: signal.side,
          stopPct: stopOf(signal),
          tickedRuleIds: ticked,
          tradesToday: s.tradesToday,
          tz: s.tz,
        })
      : null
  const reasonMissing = reasoning.trim().length === 0

  // What the user sees now; compared at the tap with the same values read again inside the lock.
  const seenNow: SeenAtTap = {
    access: sendAccess,
    breakList: outcome?.breakList ?? '',
    journey,
    limits: planV && s.limits ? { loss: s.limits.maxLossPerTradeUsd, trades: s.limits.maxTradesPerDay } : null,
    outcome: outcome?.outcome ?? null,
    planVersion: planV?.version ?? null,
    signalId: signal.id,
    sizeUsd,
    stopPct: signal.sl_pct ?? null,
    wallet,
  }

  /** Everything again, fresh: time, zone, wallet, journey, access, the plan in force, today's limits and count. */
  async function recheck(): Promise<Recheck> {
    const now = clock()
    const tz = deviceTz()
    const freshWallet = sessionStore.snapshot()?.address ?? ''
    const j = await journeyAtTap()
    const acc = await access2.atTap()
    const base: SeenAtTap = { ...seenNow, access: acc, breakList: '', journey: j, limits: null, outcome: null, planVersion: null, wallet: freshWallet }
    if (acc === 'paused') return { blocked: ACCESS_PAUSED_TITLE, outcome: null, seen: base }
    if (acc !== 'checked') return { outcome: null, seen: base }
    let st = getDiscipline()
    if (st.status !== 'ready' || (st.wallet ?? '') !== freshWallet) return { blocked: UNREADABLE_TITLE, outcome: null, seen: base }
    const plan = currentPlan(st)
    if (!plan) return { outcome: null, seen: base }
    // Today's count (A4): a fresh server list, by wallet and distinct order id, in today's fixed window.
    const latest = await portfolio.refetch().catch(() => null)
    if (latest?.isSuccess && latest.data) recordOrders(latest.data.orders, Math.floor(latest.dataUpdatedAt / 1000))
    st = getDiscipline()
    const day = rollDay(now, tz)
    const counted = countToday(day, st.ledger, st.diary, st.wallet ?? '')
    if (!counted.trusted) return { blocked: COUNT_UNTRUSTED_TITLE, outcome: null, seen: base }
    const limits = limitsForToday(st.versions, now, tz, day.start)
    if (!limits) return { blocked: UNREADABLE_TITLE, outcome: null, seen: base }
    const o = preTradeCheck({
      asset,
      limits,
      nowSec: now,
      plan: plan.plan,
      sizeUsd,
      own: signal.own,
      leverage: signal.leverage,
          side: signal.side,
          stopPct: stopOf(signal),
      tickedRuleIds: ticked,
      tradesToday: counted.count,
      tz,
    })
    return {
      outcome: o,
      seen: {
        ...base,
        breakList: o.breakList,
        limits: { loss: limits.maxLossPerTradeUsd, trades: limits.maxTradesPerDay },
        outcome: o.outcome,
        planVersion: plan.version,
      },
    }
  }

  /** Inside the lock, after the fresh check passed: the diary entry first, then the one send. */
  async function write(
    fresh: Recheck,
    confirmedBreak: boolean,
    send: (order: CheckedOrder) => Promise<FlowResult>,
  ): Promise<'sent' | 'not-written'> {
    const o = fresh.outcome
    const id = newEntryId()
    // T-PD-08 A6: the exact receipt key is in the entry before the POST, so a restart can look the order up by it.
    const key = newIdempotencyKey()
    let written = true
    try {
      addEntry(
        buildEntry({
          claim: signal.claim,
          confirmedBreak: confirmedBreak && o?.outcome === 'breaks',
          grade: signal.grade,
          id,
          journey: fresh.seen.journey,
          key,
          nowSec: clock(),
          planVersion: fresh.seen.planVersion,
          reasoning,
          rows: o?.rows ?? [],
          rules: o?.rules ?? [],
          signal,
          sizeUsd,
          wallet: fresh.seen.wallet,
        }),
      )
    } catch {
      // A checked order is never sent without its entry (it holds today's slot). An unchecked one may go without.
      if (o) return 'not-written'
      written = false
    }
    const safely = (fn: () => void) => {
      try {
        if (written) fn()
      } catch {
        // The store refused (it became unreadable): the order's own record in the portfolio remains.
      }
    }
    let r: FlowResult
    try {
      r = await send({
        expect: { sl_pct: signal.sl_pct, tp_pct: signal.tp_pct },
        key,
        maxLossUsd: fresh.seen.limits?.loss,
        signalId: signal.id,
        sizeUsd,
      })
    } catch {
      safely(() => removeEntry(id))
      return 'sent'
    }
    if (r.kind === 'placed') {
      const order = r.order
      safely(() => {
        const e = getDiscipline().diary.find((x) => x.id === id)
        if (e) updateEntry(id, applyOrder(e, order))
      })
    } else if (r.kind === 'unknown') {
      const k = r.pending.key
      safely(() => updateEntry(id, { key: k, state: 'unknown' }))
    } else {
      // Refused or not sent: nothing is written and today's count does not rise ((c).6).
      safely(() => removeEntry(id))
      return 'sent'
    }
    if (!written) return 'sent'
    const list = o?.breakList ?? ''
    setLast({
      entryId: id,
      text: !o
        ? 'In your diary as: No plan at the time.'
        : list
          ? `In your diary as: Broke the plan (${list}).`
          : 'In your diary as: Followed the plan.',
      wallet: fresh.seen.wallet,
    })
    setForm(blankForm(key))
    return 'sent'
  }

  async function run(send: (order: CheckedOrder) => Promise<FlowResult>, confirmedBreak: boolean) {
    setNotice(null)
    const r = await guardedSend({
      confirmedBreak,
      lock: sendLock,
      reasoning,
      recheck,
      seen: seenNow,
      send: (fresh) => write(fresh, confirmedBreak, send),
    }).catch(() => ({ kind: 'blocked' as const, reason: 'Nothing was sent. Try again.' }))
    if (r.kind === 'changed') setNotice({ key: noticeKey, lines: r.changes, title: 'Nothing was sent. Since you checked:' })
    else if (r.kind === 'blocked') setNotice({ key: noticeKey, lines: ['Nothing was sent.'], title: r.reason })
    else if (r.result === 'not-written')
      setNotice({ key: noticeKey, lines: [], title: 'Your diary could not be saved, so nothing was sent.' })
  }

  /** The tap: one lock from here to the end of the send (A3). */
  function onPress(send: (order: CheckedOrder) => Promise<FlowResult>) {
    if (!sendLock.acquire()) return
    if (outcome && reasonMissing) {
      setReasonTouched(true)
      sendLock.release()
      return
    }
    if (outcome?.outcome === 'breaks') {
      Alert.alert(
        outcome.alertTitle,
        outcome.alertBody,
        [
          { onPress: () => sendLock.release(), style: 'cancel', text: 'Go back' },
          { onPress: () => void run(send, true), text: 'Place it anyway' },
        ],
        { cancelable: true, onDismiss: () => sendLock.release() },
      )
      return
    }
    void run(send, false)
  }

  const noticeBanner = notice ? (
    <Banner body={notice.lines.join(' ') || undefined} kind="warning" title={notice.title} />
  ) : null

  const offer =
    showPlanOffer(access, !!s.plan, s.planOffered) ? (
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
        Check paper trades against your size, stop and daily limit.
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

  if (sendAccess === 'paused') {
    // T-PD-08 A5: whether the plan applies is not known yet, so nothing is sent until it is.
    return {
      active: false,
      after,
      banner: (
        <Banner
          action={<Button label="Try again" onPress={access2.retry} variant="text" />}
          body={ACCESS_PAUSED_BODY}
          kind="warning"
          title={ACCESS_PAUSED_TITLE}
        />
      ),
      block: null,
      button: (label) => ({ disabled: true, label, variant: 'primary' }),
      line: null,
      offer: null,
      onPress: () => undefined,
    }
  }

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
      banner: noticeBanner,
      block: null,
      button: (label) => ({ disabled: busy, label: busy ? 'Checking…' : label, variant: 'primary' }),
      line: null,
      offer,
      onPress,
    }
  }

  const p = planV.plan
  // T-PD-16: an own idea's exits are the user's own, so there is no signal's exit to compare with the plan's.
  const exitDiffs = signal.own ? [] : exitDifferences(p, signal.sl_pct, signal.tp_pct)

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
          <T variant="noteStrong">Tick rules followed</T>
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

  // T-PD-08 A4: no checked order goes out on a count that cannot be trusted.
  const countUntrusted = !s.countTrusted
  const banner = noticeBanner ? (
    noticeBanner
  ) : countUntrusted ? (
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
    // The override is outlined so an enabled one never looks disabled; it still opens the explicit confirmation (B6).
    button: (label) =>
      busy
        ? { disabled: true, label: 'Checking…', variant: outcome.outcome === 'breaks' ? 'choice' : 'primary' }
        : outcome.outcome === 'breaks'
          ? { disabled: reasonMissing || countUntrusted, label: 'Review plan break', variant: 'choice' }
          : { disabled: outcome.outcome === 'hard' || reasonMissing || countUntrusted, label, variant: 'primary' },
    // Until the reason is written, the line says what is missing; then the outcome, announced (T-PD-08 B5).
    line: outcome.line ? (
      <T accessibilityLiveRegion="polite" style={{ textAlign: 'center' }} variant="meta">
        {reasonMissing ? 'Add a reason to continue.' : outcome.line}
      </T>
    ) : null,
    offer,
    onPress,
  }
}
