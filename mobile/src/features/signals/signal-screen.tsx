import { useLocalSearchParams } from 'expo-router'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'

import { computeRuleLine, RULE_LINES, ruleLineFor } from '@/features/charts/rule-lines'
import {
  bandLabel,
  bandOverlay,
  HOUR,
  markersFromTriggers,
  planAnchor,
  planOverlay,
  toChartCandles,
} from '@/features/charts/tv/overlays'
import { type ChartPayload, TvChart } from '@/features/charts/tv/tv-chart'
import type { Evidence, SetupCard, SignalRecord } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { usd, utcShort, utcTime } from '@/features/data/format'
import {
  evidenceIdFor,
  useCandles,
  useEvidence,
  useNow,
  useQuote,
  useSetupFeed,
  useSignalGroup,
} from '@/features/data/hooks'
import { type SignInFlow, useSignedIn, useSignInFlow } from '@/features/auth/sign-in-panel'
import { OutcomeBar } from '@/features/discover/setup-feed'
import { PaperOrderCard } from '@/features/paper/paper-order-card'
import { barHidden, guardedBarPress, panelOnScreen, showStickyBar } from '@/features/paper/bar-visibility'
import { type PaperCtaState, paperCta } from '@/features/paper/paper-cta'
import { factStacked } from '@/features/signals/fact-layout'
import { canPaperTrade } from '@/features/paper/order-plan'
import { usePendingOrder } from '@/features/paper/use-paper'
import { GradeBadge, pctLevel, SignalMeta, StatusLine } from '@/features/signals/signal-card'
import type { SignalGroup } from '@/features/signals/group'
import { INDICATORS, indicatorRowText } from '@/features/signals/indicator-format'
import { plainRuleName } from '@/features/signals/plain-names'
import { plansToRender, resolvedRows } from '@/features/signals/detail-sections'
import {
  CARD_NOTICE,
  casesCount,
  checkedLine,
  datedOutcomes,
  firstValidPeriod,
  GRADE_BASIS_TEXT,
  type IndicatorValue,
  notMeasuredText,
  netRText,
  noDotsText,
  PAST_TRADES_LABEL,
  pastPeriodLabel,
  PERIOD_WITHHELD_TEXT,
  provisionalChartNote,
  RESOLUTION_TEXT,
  shortSampleLine,
  SIGNAL_NOTICE,
} from '@/features/signals/signal-types'
import { color, radius, space } from '@/theme/tokens'
import { Button, Disclosure, Divider, Icon, Notice, Screen, SectionHead, Segmented, Skeleton, type IconName, type ScrollHandle } from '@/ui/primitives'
import { T } from '@/ui/text'

export function SignalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useSignalGroup(id)

  if (q.isLoading) {
    return (
      <Screen>
        <Skeleton height={28} style={{ width: 220 }} />
        <Skeleton height={320} />
        <Skeleton height={160} />
      </Screen>
    )
  }
  if (q.isError && !q.group) {
    return (
      <Screen>
        <Notice
          action={<Button icon="refresh-cw" label="Retry" onPress={() => void q.refetch()} variant="secondary" />}
          body={plainApiError(q.error)}
          icon="wifi-off"
          title="Signal unavailable"
          tone="danger"
        />
      </Screen>
    )
  }
  if (!q.group) {
    return (
      <Screen>
        <Notice
          body="It may be older than the latest 200 signals the app loads. Open Discover for the current feed."
          icon="circle-alert"
          title="Signal not found"
        />
      </Screen>
    )
  }
  return <SignalDetail group={q.group} signals={q.signals} />
}

function SignalDetail({ group, signals }: { group: SignalGroup; signals: SignalRecord[] }) {
  const grade = group.grade
  const baseAsset = group.market_id.split('-')[0] ?? ''
  const trig = group.trigger_close_ts
  const [planIdx, setPlanIdx] = useState(0)
  const plan = group.variants[Math.min(planIdx, group.variants.length - 1)]!
  const nowSec = useNow(30_000)
  const candles = useCandles(group.market_id, 500)
  const setups = useSetupFeed()

  // What the closed "How this plan did before" and "Live record" rows say about themselves.
  const planEvidenceId = evidenceIdFor(plan)
  const planEvidence = useEvidence(planEvidenceId)
  const planOutcomes = planEvidence.data?.outcomes ?? plan.outcomes ?? null
  const planPeriod = firstValidPeriod(
    planEvidence.data?.test_window,
    setups.data?.setups.find((s) => s.id === planEvidenceId)?.outcome_period,
  )
  // Percentages only with their dates (T-A5-20 TXT02): until both are known the closed row shows no figure.
  const datedPlan = datedOutcomes(planOutcomes, planPeriod)
  const checked = datedPlan ? checkedLine(datedPlan.o, datedPlan.period) : null
  const liveRows = resolvedRows(group, signals)

  // Sticky paper-trade bar (T-A5-12 item 13): the bar starts the sign-in flow or takes you to the order panel below.
  const { signedIn } = useSignedIn()
  const signInFlow = useSignInFlow()
  const scrollRef = useRef<ScrollHandle | null>(null)
  const orderY = useRef(0)
  const afterSignIn = useRef(false)
  const planNo = Math.min(planIdx, group.variants.length - 1) + 1
  const cta = usePaperCta({ nowSec, plan: planNo, planCount: group.variants.length, signal: plan })

  // The bar is hidden while the order panel (which has its own Place order button) is on screen (T-A5-13 item 1). Only
  // where the panel is lives in state; whether the bar is hidden is derived from it and the current CTA at render
  // (T-A5-16 BAR01), so a ready -> pending change shows the bar on that same render. Scroll events only change state
  // when the panel enters or leaves the visible area, so scrolling does not re-render the screen.
  const metrics = useRef({ footerH: 0, scrollY: 0, viewportH: 0 })
  const panel = useRef<{ top: number; bottom: number } | null>(null)
  const [panelIsOnScreen, setPanelIsOnScreen] = useState(false)
  const evaluateBar = () =>
    setPanelIsOnScreen(
      panelOnScreen({
        coveredBottom: metrics.current.footerH,
        panelBottom: panel.current?.bottom ?? null,
        panelTop: panel.current?.top ?? null,
        scrollY: metrics.current.scrollY,
        viewportH: metrics.current.viewportH,
      }),
    )
  const openOrder = () => scrollRef.current?.scrollTo({ animated: true, y: Math.max(0, orderY.current - 12) })
  useEffect(() => {
    // Signed in from the bar: carry on to the order panel.
    if (signedIn && afterSignIn.current) {
      afterSignIn.current = false
      scrollRef.current?.scrollTo({ animated: true, y: Math.max(0, orderY.current - 12) })
    }
  }, [signedIn])

  return (
    <Screen
      // No bar at all once the signal is over (T-A5-19; SIMPLE_CHANGES.md §2.2): the back arrow does the same.
      footer={
        showStickyBar(cta.kind) ? (
          <PaperBar
            cta={cta}
            flow={signInFlow}
            hidden={barHidden(cta.kind, panelIsOnScreen)}
            onOpenOrder={openOrder}
            onSignIn={() => {
              afterSignIn.current = true
              signInFlow.start()
            }}
          />
        ) : undefined
      }
      gap={space[4]}
      onMetrics={(m) => {
        metrics.current = m
        evaluateBar()
      }}
      scrollRef={scrollRef}
    >
      {/* SIMPLE_CHANGES.md §2.2, top to bottom: the signal's line, the rule's sentence, the grade, the count and period,
          the short notice. No codes, no second headline, no local time. */}
      <View style={{ gap: space[2] }}>
        <SignalMeta base={baseAsset} ts={trig} withYear />
        <T accessibilityRole="header" variant="claimLarge">
          {plainRuleName(group.variants[0]!)}
        </T>
        <GradeBadge grade={grade} style={{ marginTop: space[1] }} withKind />
        {group.gradesDiffer ? (
          <T variant="meta">The two plans have different grades; the more cautious one is shown.</T>
        ) : null}
        {checked ? (
          <T tone={color.muted} variant="note">
            {checked}
          </T>
        ) : planOutcomes ? (
          <T variant="meta">{PERIOD_WITHHELD_TEXT}</T>
        ) : null}
        <T variant="notice">{CARD_NOTICE}</T>
      </View>

      {group.variants.length > 1 ? (
        <Segmented
          accessibilityLabel="Plan shown on the chart"
          onChange={(k) => setPlanIdx(Number(k))}
          options={group.variants.map((_, i) => ({ key: String(i), label: `Plan ${i + 1}` }))}
          value={String(planIdx)}
        />
      ) : null}

      <SignalChart candlesQuery={candles} nowSec={nowSec} signal={plan} />

      {/* Only the plan the tabs select (T-A5-18 item 4.5). */}
      {plansToRender(group.variants, planIdx).map((p) => (
        <PlanLevels key={p.variant.id} signal={p.variant} />
      ))}

      <View style={{ gap: space[1] }}>
        <SectionHead title="More" />
        <View>
          <Disclosure summary={datedPlan ? casesCount(datedPlan.o) : undefined} title="How this plan did before">
            <PastResults setups={setups.data?.setups} signal={plan} />
          </Disclosure>
          <Divider />
          <Disclosure title="Market context">
            <T variant="meta">
              Descriptive only. These values do not make or change the signal and are not combined into a score. Pctl is
              where the value sits within this asset&apos;s own history.
            </T>
            {group.variants[0]!.indicators ? (
              // A compact table: no gap between rows, each row 22 dp (about 58 px on the Samsung, above the 44 px floor).
              <View>
                {INDICATORS.map((ind) => {
                  const v = group.variants[0]!.indicators?.[ind.key]
                  return v ? <IndicatorRow fmt={ind.fmt} key={ind.key} label={ind.label} value={v} /> : null
                })}
              </View>
            ) : (
              <T variant="meta">Context values are not available for this trigger.</T>
            )}
          </Disclosure>
          <Divider />
          <Disclosure title="Live record">
            {plan.status === 'RESOLVED' ? <StatusLine nowSec={nowSec} signal={plan} /> : null}
            <ForwardRecord record={group.variants[0]!.record_hash} rows={liveRows} />
          </Disclosure>
          <Divider />
          <Disclosure title="Chart key">
            <ChartKey signal={plan} />
          </Disclosure>
          <Divider />
        </View>
      </View>

      <View
        onLayout={(e) => {
          const { y, height } = e.nativeEvent.layout
          orderY.current = y
          panel.current = { bottom: y + height, top: y }
          evaluateBar()
        }}
      >
        <PaperOrderCard nowSec={nowSec} signInFlow={signInFlow} signal={plan} />
      </View>

      <View style={{ gap: space[3] }}>
        <T variant="notice">{SIGNAL_NOTICE}</T>
        <T variant="meta">Chart by TradingView Lightweight Charts™ on CoinGecko hourly data.</T>
      </View>
    </Screen>
  )
}

// Sticky action bar above the tab bar. Which state it is in comes from paperCta (tested). It never places an order: the
// order panel keeps the size choice, the explanation and every guard (pending order, cooldown, one open position).
function usePaperCta(input: { signal: SignalRecord; plan: number; planCount: number; nowSec: number }) {
  const { session, signedIn } = useSignedIn()
  const pending = usePendingOrder(session?.address ?? null)
  return paperCta({
    eligible: canPaperTrade(input.signal, input.nowSec),
    pending,
    plan: input.plan,
    planCount: input.planCount,
    signedIn,
  })
}

function PaperBar({
  cta,
  hidden,
  flow,
  onSignIn,
  onOpenOrder,
}: {
  cta: PaperCtaState
  /** Out of sight while the order panel is on screen. Still laid out, so showing it again moves nothing. */
  hidden: boolean
  flow: SignInFlow
  onSignIn: () => void
  onOpenOrder: () => void
}) {
  // The press handler reads this at press time, so a press that began while the bar was visible is still dropped if the
  // bar has been hidden since (T-A5-16 BAR02). The button is also disabled while hidden.
  const hiddenRef = useRef(hidden)
  useLayoutEffect(() => {
    hiddenRef.current = hidden
  }, [hidden])
  const note =
    cta.kind === 'signed_out'
      ? 'Sign in to save virtual trades. Setting up a new paper portfolio costs a Solana network fee.'
      : cta.kind === 'pending'
        ? 'We could not confirm an earlier order. Check it before placing another.'
        : (cta.note ?? null)
  return (
    <View
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      pointerEvents={hidden ? 'none' : 'auto'}
      style={{
        backgroundColor: color.paper,
        borderTopColor: color.line,
        borderTopWidth: 1,
        gap: 6,
        opacity: hidden ? 0 : 1,
        paddingBottom: 10,
        paddingHorizontal: space.gutter,
        paddingTop: 10,
      }}
    >
      {note ? <T variant="meta">{note}</T> : null}
      <Button
        accessibilityHint={
          cta.kind === 'signed_out'
            ? 'Connects your wallet and signs in. Signing in moves no funds.'
            : 'Goes to the paper order panel. Nothing is placed until you confirm there.'
        }
        disabled={cta.disabled || hidden}
        icon={cta.kind === 'pending' ? 'clock' : cta.kind === 'signed_out' ? 'wallet' : 'receipt'}
        label={cta.label}
        loading={cta.kind === 'signed_out' && (flow.connecting || flow.signIn.isPending)}
        onPress={() =>
          guardedBarPress(hiddenRef.current, () =>
            cta.action === 'sign_in' ? onSignIn() : cta.action === 'open_order' ? onOpenOrder() : undefined,
          )
        }
        variant={cta.kind === 'pending' ? 'secondary' : 'primary'}
      />
    </View>
  )
}

// The selected plan's levels as key and value rows (SIMPLE_CHANGES.md §2.2 item 9): label in `body` `muted`, value in
// `bodyStrong` with tabular figures. Prices come from the reference entry; while it is not known yet (the plan is drawn
// from the trigger close) only the percentages are shown, so no price is offered that the engine has not set.
function PlanLevels({ signal }: { signal: SignalRecord }) {
  const anchor = planAnchor(signal)
  const known = anchor && !anchor.provisional ? anchor : null
  const price = (v: number) => usd(v * 1e6)
  const entryLabel = signal.reference_entry_ts ? `Entry, ${utcTime(signal.reference_entry_ts)} open` : 'Entry, next hourly open'
  return (
    <View>
      {signal.tp_pct ? (
        <KeyValue k={`Target ${pctLevel(signal.tp_pct, '+')}`} v={known ? price(known.entry * (1 + known.tp)) : '—'} />
      ) : null}
      <KeyValue k={entryLabel} v={known ? price(known.entry) : 'Not known yet'} />
      {signal.sl_pct ? (
        <KeyValue k={`Stop ${pctLevel(signal.sl_pct, '−')}`} v={known ? price(known.entry * (1 - known.sl)) : '—'} />
      ) : null}
      <KeyValue k="Time limit" v={`${signal.horizon_bars > 0 ? signal.horizon_bars : 24} hours`} />
      {signal.status === 'RESOLVED' && signal.resolution ? (
        <KeyValue k="What happened" v={RESOLUTION_TEXT[signal.resolution].short} />
      ) : null}
      <T style={{ marginTop: space[3] }} variant="meta">
        Levels are relative to the reference entry, the next hourly open. Your own fill will differ, and acting before
        that open is not what was tested.
      </T>
    </View>
  )
}

function KeyValue({ k, v }: { k: string; v: string }) {
  return (
    <View
      accessibilityLabel={`${k}: ${v}`}
      accessible
      style={{
        alignItems: 'center',
        borderBottomColor: color.line,
        borderBottomWidth: 1,
        flexDirection: 'row',
        gap: space[3],
        justifyContent: 'space-between',
        minHeight: 52,
        paddingVertical: space[2],
      }}
    >
      <T style={{ flexShrink: 1 }} tone={color.muted} variant="body">
        {k}
      </T>
      <T style={{ textAlign: 'right' }} variant="bodyStrong">
        {v}
      </T>
    </View>
  )
}

// One row per indicator: name, then value and percentile (T-A5-12 item 15).
function IndicatorRow({ label, value, fmt }: { label: string; value: IndicatorValue; fmt: (v: number) => string }) {
  return (
    <View
      accessibilityLabel={`${label}: ${fmt(value.value)}, higher than ${Math.round(value.pct_rank)} percent of this asset's history.`}
      accessible
      style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between', minHeight: 22 }}
    >
      <T style={{ flexShrink: 1 }} tone={color.ink} variant="meta">
        {label}
      </T>
      <T style={{ textAlign: 'right' }} tone={color.ink} variant="meta">
        {indicatorRowText(fmt, value)}
      </T>
    </View>
  )
}

function Fact({ k, v }: { k: string; v: string }) {
  // A long value goes under its label, left-aligned, instead of a right-aligned block beside it (T-A5-13 item 3).
  if (factStacked(v)) {
    return (
      <View style={{ gap: 2 }}>
        <T variant="meta">{k}</T>
        <T tone={color.ink} variant="meta">
          {v}
        </T>
      </View>
    )
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
      <T variant="meta">{k}</T>
      <T style={{ flexShrink: 1, textAlign: 'right' }} tone={color.ink} variant="meta">
        {v}
      </T>
    </View>
  )
}

const SEGMENT_TEXT: Record<Evidence['test_window']['segment'], string> = {
  ALL_HISTORY: 'all history',
  TEST: 'locked test',
  TRAIN: 'train',
  VALIDATION: 'validation',
}

// How this rule did in the past: the train and validation outcome mix with its period and sample (descriptive only
// until a locked final run passes), from GET /v1/setups/{id}/evidence.
function PastResults({ signal, setups }: { signal: SignalRecord; setups: SetupCard[] | undefined }) {
  const id = evidenceIdFor(signal)
  const ev = useEvidence(id)
  const e = ev.data
  const o = e?.outcomes ?? signal.outcomes ?? null
  const setup = setups?.find((s) => s.id === id)
  // Percentages only with a usable dated period (T-A5-20 TXT02, T-A5-21): the evidence's test window, else the setup's
  // outcome period, whichever is valid first. The label below prints that same validated window.
  const evidenceWindow = firstValidPeriod(e?.test_window)
  const dated = datedOutcomes(o, firstValidPeriod(e?.test_window, setup?.outcome_period))

  // The body of the "How this plan did before" disclosure; its "not a probability" line is the screen's one notice line.
  return (
    <>
      {ev.isLoading ? <Skeleton height={90} /> : null}
      {dated ? (
        <>
          <OutcomeBar sl={dated.o.sl_first} timeout={dated.o.timeout} tp={dated.o.tp_first} />
          {shortSampleLine(dated.o, dated.period) ? <T variant="meta">{shortSampleLine(dated.o, dated.period)}</T> : null}
          <T variant="meta">Long only · 1× · Fees and slippage modelled</T>
          <Fact
            k={PAST_TRADES_LABEL}
            v={`${dated.o.n}${dated.o.n_effective ? ` (${dated.o.n_effective} non-overlapping)` : ''}`}
          />
          <Fact
            k="Period"
            v={pastPeriodLabel(
              dated.period,
              e && evidenceWindow
                ? e.state === 'LOCKED_FINAL'
                  ? SEGMENT_TEXT[e.test_window.segment]
                  : 'train and validation, descriptive only'
                : null,
            )}
          />
          {e ? (
            <>
              <Fact
                k="Net result after costs"
                v={
                  e.net_expectancy_r
                    ? `${e.net_expectancy_r.point.toFixed(2)}R (${Math.round(e.net_expectancy_r.ci_level * 100)}% interval ${e.net_expectancy_r.lo.toFixed(2)} to ${e.net_expectancy_r.hi.toFixed(2)})`
                    : notMeasuredText(e)
                }
              />
              <Fact
                k="Costs modelled"
                v={`fee ${e.costs.fee_bps_per_side} bp + slippage ${e.costs.slippage_bps_per_side} bp per side${e.costs.half_spread_bps !== undefined ? `, half-spread ${e.costs.half_spread_bps} bp` : ''}`}
              />
              {e.same_bar_rule === 'STOP_FIRST' ? <Fact k="Same-hour tie" v="the stop counts first" /> : null}
              {e.grade_basis && GRADE_BASIS_TEXT[e.grade_basis] ? (
                <T variant="meta">{GRADE_BASIS_TEXT[e.grade_basis]}</T>
              ) : null}
            </>
          ) : null}
        </>
      ) : ev.isLoading ? null : o ? (
        <T variant="meta">Past outcomes are withheld until their test period is available.</T>
      ) : (
        <T variant="meta">No past-case record is available for this rule on this asset.</T>
      )}
      {ev.isError ? (
        <T
          tone={color.warn}
          variant="meta"
        >{`Detailed evidence could not be loaded (${plainApiError(ev.error)}).`}</T>
      ) : null}
    </>
  )
}

// Live record of this rule: every trigger is stored with a hash when published and resolved later from real candles.
function ForwardRecord({ rows, record }: { rows: SignalRecord[]; record: string }) {
  const shown = rows.slice(0, 6)
  return (
    <>
      <T variant="meta">
        Every live trigger is stored with a hash when published and resolved later from real candles, losses included.
        It cannot be edited.
      </T>
      {shown.length ? (
        <>
          {shown.map((s, i) => (
            <View key={s.id}>
              {i ? <Divider /> : null}
              <ForwardRow signal={s} />
            </View>
          ))}
          <T variant="meta">{`${rows.length} resolved in the latest 200 signals loaded.`}</T>
        </>
      ) : (
        <T variant="meta">No live trigger of this rule has resolved yet.</T>
      )}
      <T selectable variant="mono">{`record hash ${record.slice(0, 16)}…`}</T>
    </>
  )
}

function ForwardRow({ signal }: { signal: SignalRecord }) {
  const res = signal.resolution
  const cfg = {
    GAP: { icon: 'triangle-alert' as IconName, tone: color.muted },
    NO_FILL: { icon: 'ban' as IconName, tone: color.muted },
    SL: { icon: 'octagon' as IconName, tone: color.down },
    TIMEOUT: { icon: 'clock' as IconName, tone: color.muted },
    TP: { icon: 'target' as IconName, tone: color.ink },
  }[res ?? 'TIMEOUT']
  const net = netRText(signal.net_r)
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 44 }}>
      <Icon name={cfg.icon} size={16} tone={cfg.tone} />
      <View style={{ flex: 1 }}>
        <T tone={color.ink} variant="meta">
          {res ? RESOLUTION_TEXT[res].short : 'Resolved'}
        </T>
        <T variant="meta">{`Triggered ${utcShort(signal.trigger_close_ts ?? signal.data_cutoff_ts)} UTC · ${signal.rule_id ?? ''}`}</T>
      </View>
      {net ? (
        <T tone={cfg.tone} variant="bodyStrong">
          {net.replace(' after costs', '')}
        </T>
      ) : null}
    </View>
  )
}

// Signal chart (ADR 0005 §3): candles, live quote, the plan lines from the signal, the rule's own level line (engine),
// and, from the evidence endpoint, the past-trigger forward band and markers with their sample size and period.
function SignalChart({
  signal,
  candlesQuery,
  nowSec,
}: {
  signal: SignalRecord
  candlesQuery: ReturnType<typeof useCandles>
  nowSec: number
}) {
  const marketId = signal.market_id
  const quote = useQuote(marketId)
  const ev = useEvidence(evidenceIdFor(signal))
  const all = candlesQuery.data?.candles
  const rule = ruleLineFor(signal.rule_id)
  const anchor = useMemo(() => planAnchor(signal), [signal])
  const band = ev.data?.forward_band ?? signal.forward_band ?? null
  // The band's label (sample, validated dates, "Not a forecast"); null when the sample size is unusable, and then the
  // band is not drawn either (T-A5-24).
  const bandText = band ? bandLabel(band) : null

  const overlays = useMemo(() => {
    if (!all?.length) return null
    const markers = markersFromTriggers(ev.data?.past_triggers, all)
    const bandPts = anchor ? bandOverlay(band, anchor.entry, anchor.entryTime) : null
    // Show from a little before the entry bar to the end of the data, so an older signal's plan is still in view.
    const sinceEntry = anchor ? all.filter((c) => c.open_ts >= anchor.entryTime - 12 * HOUR).length : 72
    return { bandPts, markers, visible: Math.min(500, Math.max(48, sinceEntry + 14)) }
  }, [all, anchor, band, ev.data?.past_triggers])

  const payload = useMemo<ChartPayload | null>(() => {
    if (!all?.length || !overlays) return null
    return {
      band: overlays.bandPts,
      candles: toChartCandles(all),
      futureBars: 26,
      live: quote.data ? { price: quote.data.price / 1e6, stale: quote.data.stale } : null,
      markers: overlays.markers,
      plan: anchor ? planOverlay(anchor.entry, anchor.entryTime, anchor.sl, anchor.tp, anchor.horizonBars) : null,
      ruleLines: rule ? [{ color: RULE_LINES[rule].color, points: computeRuleLine(all, rule) }] : [],
      visibleBars: overlays.visible,
    }
  }, [all, anchor, overlays, quote.data, rule])

  return (
    <View style={{ gap: space[2] }}>
      {payload ? (
        <TvChart
          accessibilityLabel={`${marketId} hourly chart with the plan levels${rule ? `, the ${RULE_LINES[rule].short} line` : ''}${bandText && overlays?.bandPts ? `. ${bandText}` : '.'}`}
          height={320}
          hint={false}
          payload={payload}
        />
      ) : candlesQuery.isError ? (
        <Notice
          body="The chart needs the backend; the plan below still applies."
          icon="wifi-off"
          title="Chart unavailable"
          tone="warning"
        />
      ) : (
        <View style={{ backgroundColor: color.paperSunk, borderRadius: radius.sm, height: 320 }} />
      )}
      {/* No heading and no instructions above the chart (§2.2 item 7). The band's own label, with its sample, dates and
          "Not a forecast", stays visible under it (T-A5-20 TXT01); the chart's accessibility label carries the same. */}
      {bandText && overlays?.bandPts ? <T variant="meta">{bandText}</T> : null}
      {anchor?.provisional ? (
        <T tone={color.warn} variant="meta">
          {provisionalChartNote(signal.reference_entry_ts, nowSec)}
        </T>
      ) : null}
      {ev.isError ? (
        <T tone={color.warn} variant="meta">{`Past-trigger overlays could not be loaded (${plainApiError(ev.error)}).`}</T>
      ) : null}
    </View>
  )
}

// The chart key, behind "Chart key" under "More" (§2.2 item 11), with the touch instructions that used to sit above
// the chart. Swatches follow the chart's colours (chart-html.ts).
function ChartKey({ signal }: { signal: SignalRecord }) {
  const ev = useEvidence(evidenceIdFor(signal))
  const candles = useCandles(signal.market_id, 500)
  const rule = ruleLineFor(signal.rule_id)
  const band = ev.data?.forward_band ?? signal.forward_band ?? null
  const bandText = band ? bandLabel(band) : null
  const all = candles.data?.candles
  const markerCount = useMemo(() => (all?.length ? markersFromTriggers(ev.data?.past_triggers, all).length : 0), [all, ev.data?.past_triggers])
  const total = ev.data?.past_triggers_total
  return (
    <View style={{ gap: 6 }}>
      <T variant="meta">Drag to pan, pinch to zoom, touch and hold to read a candle. Times are UTC.</T>
      <Key swatch={color.brand} text="Target and the time-limit box" />
      <Key swatch={color.down} text="Stop" />
      {rule ? <Key swatch={RULE_LINES[rule].color} text={`${RULE_LINES[rule].label}, computed from CoinGecko history`} /> : null}
      {bandText ? (
        <Key swatch={color.warn} text="Shaded band: price after past triggers (label under the chart)" />
      ) : ev.isLoading ? (
        <T variant="meta">Loading the past-trigger band…</T>
      ) : (
        <T variant="meta">No past-trigger band is available for this rule.</T>
      )}
      {markerCount ? (
        <Key
          swatch={color.flat}
          text={`Dots: ${markerCount} past triggers on these candles by outcome (target first, stop first, timeout).`}
        />
      ) : total ? (
        <T variant="meta">{noDotsText(total, firstValidPeriod(ev.data?.test_window))}</T>
      ) : null}
    </View>
  )
}

function Key({ swatch, text }: { swatch: string; text: string }) {
  return (
    <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: 8 }}>
      <View style={{ backgroundColor: swatch, borderRadius: 3, height: 10, marginTop: 4, width: 10 }} />
      <T style={{ flex: 1 }} variant="meta">
        {text}
      </T>
    </View>
  )
}
