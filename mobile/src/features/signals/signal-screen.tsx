import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'

import { computeRuleLine, RULE_LINES, ruleLineFor } from '@/features/charts/rule-lines'
import {
  bandLabel,
  bandOverlay,
  HOUR,
  markersFromTriggers,
  monthYear,
  planAnchor,
  planOverlay,
  toChartCandles,
} from '@/features/charts/tv/overlays'
import { type ChartPayload, TvChart } from '@/features/charts/tv/tv-chart'
import type { Evidence, SetupCard, SignalRecord } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { assetName, utcDate, utcShort, utcTime } from '@/features/data/format'
import {
  evidenceIdFor,
  useCandles,
  useEvidence,
  useNow,
  useQuote,
  useSetupFeed,
  useSignalGroup,
} from '@/features/data/hooks'
import { BackButton } from '@/features/discover/market-screen'
import { OutcomeBar } from '@/features/discover/setup-feed'
import { PaperOrderCard } from '@/features/paper/paper-order-card'
import { GradeBadge, pctLevel, periodText, StatusLine } from '@/features/signals/signal-card'
import type { SignalGroup } from '@/features/signals/group'
import { groupTitle } from '@/features/signals/group'
import {
  type EvidenceGrade,
  GRADE,
  GRADE_BASIS_TEXT,
  type IndicatorValue,
  netRText,
  RESOLUTION_TEXT,
  SIGNAL_NOTICE,
} from '@/features/signals/signal-types'
import { color } from '@/theme/tokens'
import {
  Button,
  Card,
  Divider,
  Icon,
  type IconName,
  IconTile,
  Notice,
  Screen,
  Segmented,
  Skeleton,
} from '@/ui/primitives'
import { T } from '@/ui/text'

const GRADE_TEXT: Record<EvidenceGrade, string> = {
  EVIDENCE_QUALIFIED:
    'Evidence-qualified means the rule passed the publication bar for this asset in the sealed test: enough trades, an interval above zero after costs, and positive in every third of the test period.',
  INSUFFICIENT_EVIDENCE:
    'Not enough history to judge means too few trades or incomplete data to assess the rule on this asset. The trigger is shown for context only.',
  NO_EDGE:
    'No edge after costs means the rule was tested and did not show a reliable edge after costs. The trigger is shown for transparency, not as a signal to act on.',
  PENDING:
    'Evaluation pending means the locked evaluation has not run yet for this rule. Until it does, there is no evidence either way.',
}

const INDICATORS: { key: keyof NonNullable<SignalRecord['indicators']>; label: string; fmt: (v: number) => string }[] =
  [
    { fmt: (v) => v.toFixed(0), key: 'rsi_14', label: 'RSI (14)' },
    { fmt: (v) => `${v.toFixed(1)}% of price`, key: 'atr_14_pct', label: 'ATR (14)' },
    {
      fmt: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`,
      key: 'dist_mean_24h_pct',
      label: 'Price vs 24h mean',
    },
    {
      fmt: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`,
      key: 'dist_mean_72h_pct',
      label: 'Price vs 72h mean',
    },
    {
      fmt: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`,
      key: 'dist_mean_168h_pct',
      label: 'Price vs 168h mean',
    },
    { fmt: (v) => `${v.toFixed(0)}% annualised`, key: 'realized_vol_24h', label: 'Realised vol (24h)' },
  ]

export function SignalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useSignalGroup(id)

  if (q.isLoading) {
    return (
      <Screen header={<BackButton label="Back to Discover" />}>
        <Skeleton height={28} style={{ width: 220 }} />
        <Skeleton height={320} />
        <Skeleton height={160} />
      </Screen>
    )
  }
  if (q.isError && !q.group) {
    return (
      <Screen header={<BackButton label="Back to Discover" />}>
        <Notice
          action={<Button icon="refresh-cw" label="Retry" onPress={() => void q.refetch()} variant="light" />}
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
      <Screen header={<BackButton label="Back to Discover" />}>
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
  const g = GRADE[grade]
  const baseAsset = group.market_id.split('-')[0] ?? ''
  const trig = group.trigger_close_ts
  const localTime = new Date(trig * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const [planIdx, setPlanIdx] = useState(0)
  const plan = group.variants[Math.min(planIdx, group.variants.length - 1)]!
  const nowSec = useNow(30_000)
  const candles = useCandles(group.market_id, 500)
  const setups = useSetupFeed()

  return (
    <Screen
      header={
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <BackButton label="Back to Discover" />
          <IconTile label={baseAsset[0]} size={36} />
          <View style={{ flex: 1 }}>
            <T variant="small">{`${baseAsset} / USD · 1h · ${group.rule_family}`}</T>
            <T accessibilityRole="header" variant="cardTitle">
              {groupTitle(group)}
            </T>
          </View>
        </View>
      }
    >
      <View style={{ gap: 10 }}>
        <GradeBadge grade={grade} size="large" />
        <T variant="title">
          {`${g.kind} · long`}
          <T style={{ fontSize: 26 }} variant="serif">{` on ${assetName(baseAsset)}`}</T>
        </T>
        <T variant="small">{`Triggered at the ${utcShort(trig)} UTC close (${localTime} your time) · ${utcDate(trig)}`}</T>
        <T variant="body">{GRADE_TEXT[grade]}</T>
        {group.gradesDiffer ? (
          <T variant="small">
            The two plans have different grades; the more cautious one is shown above and each plan lists its own.
          </T>
        ) : null}
      </View>

      {group.variants.length > 1 ? (
        <Segmented
          accessibilityLabel="Plan shown on the chart"
          onChange={(k) => setPlanIdx(Number(k))}
          options={group.variants.map((_, i) => ({ key: String(i), label: `Plan ${i + 1}` }))}
          value={String(planIdx)}
        />
      ) : null}

      <SignalChart candlesQuery={candles} signal={plan} />

      <Card>
        <T accessibilityRole="header" variant="bodyStrong">
          {group.variants.length > 1 ? 'The two tested plans' : 'The tested plan'}
        </T>
        {group.variants.map((v, i) => (
          <View key={v.id} style={{ gap: 10 }}>
            {i ? <Divider /> : null}
            {group.variants.length > 1 ? (
              <T tone={color.ink} variant="bodyStrong">{`Plan ${i + 1} · ${v.rule_id ?? ''}`}</T>
            ) : null}
            {v.sl_pct && v.tp_pct ? <Ladder entryTs={v.reference_entry_ts} sl={v.sl_pct} tp={v.tp_pct} /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chipish label={`Time limit ${v.horizon_bars}h`} />
              <Chipish label="Long only · 1×" />
              <Chipish label="Fees + slippage modelled" />
            </View>
            <StatusLine signal={v} />
            {v.status === 'RESOLVED' && v.resolution ? (
              <T variant="small">{RESOLUTION_TEXT[v.resolution].long}</T>
            ) : null}
          </View>
        ))}
        <T variant="small">
          Levels are relative to the reference entry, the next hourly open after the signal. Your own fill in another
          app will differ, and acting earlier than that open is not what was tested.
        </T>
      </Card>

      {group.variants.map((v, i) => (
        <PastResults
          key={v.id}
          plan={group.variants.length > 1 ? i + 1 : null}
          setups={setups.data?.setups}
          signal={v}
        />
      ))}

      <Card>
        <T accessibilityRole="header" variant="bodyStrong">
          Market context at the trigger
        </T>
        <T variant="small">
          Descriptive only. These values do not make or change the signal and are not combined into a score.
        </T>
        {group.variants[0]!.indicators ? (
          INDICATORS.map((ind) => {
            const v = group.variants[0]!.indicators?.[ind.key]
            return v ? <IndicatorRow fmt={ind.fmt} key={ind.key} label={ind.label} value={v} /> : null
          })
        ) : (
          <T variant="small">Context values are not available for this trigger.</T>
        )}
      </Card>

      <ForwardRecord group={group} signals={signals} />

      <PaperOrderCard candles={candles.data?.candles} nowSec={nowSec} signal={plan} />

      <Notice
        body={`${SIGNAL_NOTICE} tradefolio.fi never places, routes or signs a trade on your behalf.`}
        icon="shield"
        title="Before you act"
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button
          icon="chart-candlestick"
          label={`${baseAsset} chart`}
          onPress={() => router.push({ params: { id: group.market_id }, pathname: '/discover/market/[id]' })}
          variant="light"
        />
        <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="light" />
      </View>
    </Screen>
  )
}

function Chipish({ label }: { label: string }) {
  return (
    <View style={{ backgroundColor: color.grey50, borderRadius: 100, paddingHorizontal: 10, paddingVertical: 4 }}>
      <T style={{ fontSize: 12 }} tone={color.inkMuted} variant="small">
        {label}
      </T>
    </View>
  )
}

function Ladder({ tp, sl, entryTs }: { tp: number; sl: number; entryTs?: number }) {
  const total = tp + sl
  return (
    <View
      accessibilityLabel={`Target ${pctLevel(tp, '+')} above entry, stop ${pctLevel(sl, '−')} below entry.`}
      accessible
      style={{ flexDirection: 'row', gap: 14 }}
    >
      <View style={{ borderRadius: 6, overflow: 'hidden', width: 10 }}>
        <View style={{ backgroundColor: color.brand400, flex: tp / total }} />
        <View style={{ backgroundColor: color.ink, height: 2 }} />
        <View style={{ backgroundColor: color.coral, flex: sl / total }} />
      </View>
      <View style={{ flex: 1, gap: 12, justifyContent: 'space-between' }}>
        <LadderRow icon="target" label="Target" tone={color.brand} value={pctLevel(tp, '+')} />
        <LadderRow
          icon="log-in"
          label={entryTs ? `Entry ref. · ${utcTime(entryTs)} open` : 'Entry ref. · next open'}
          tone={color.ink}
          value="0.0%"
        />
        <LadderRow icon="octagon" label="Stop" tone={color.coralInk} value={pctLevel(sl, '−')} />
      </View>
    </View>
  )
}

function LadderRow({ icon, label, value, tone }: { icon: IconName; label: string; value: string; tone: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
      <Icon name={icon} size={15} tone={tone} />
      <T style={{ flex: 1 }} tone={color.ink} variant="small">
        {label}
      </T>
      <T tone={tone} variant="bodyStrong">
        {value}
      </T>
    </View>
  )
}

function IndicatorRow({ label, value, fmt }: { label: string; value: IndicatorValue; fmt: (v: number) => string }) {
  return (
    <View
      accessibilityLabel={`${label}: ${fmt(value.value)}, higher than ${Math.round(value.pct_rank)} percent of this asset's history.`}
      accessible
      style={{ gap: 6 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T tone={color.ink} variant="small">
          {label}
        </T>
        <T tone={color.ink} variant="small">
          {fmt(value.value)}
        </T>
      </View>
      <View style={{ backgroundColor: color.grey100, borderRadius: 4, height: 6 }}>
        <View
          style={{
            backgroundColor: color.brand300,
            borderRadius: 4,
            height: 6,
            width: `${Math.max(2, Math.min(100, value.pct_rank))}%`,
          }}
        />
      </View>
      <T variant="micro">{`Percentile ${Math.round(value.pct_rank)} of its own history`}</T>
    </View>
  )
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
      <T variant="small">{k}</T>
      <T style={{ flexShrink: 1, textAlign: 'right' }} tone={color.ink} variant="small">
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
function PastResults({
  signal,
  plan,
  setups,
}: {
  signal: SignalRecord
  plan: number | null
  setups: SetupCard[] | undefined
}) {
  const id = evidenceIdFor(signal)
  const ev = useEvidence(id)
  const e = ev.data
  const title = plan ? `How plan ${plan} did in the past` : 'How this rule did in the past'
  const o = e?.outcomes ?? signal.outcomes ?? null
  const setupPeriod = periodText(setups?.find((s) => s.id === id))

  return (
    <Card>
      <T accessibilityRole="header" variant="bodyStrong">
        {title}
      </T>
      {ev.isLoading ? <Skeleton height={90} /> : null}
      {o ? (
        <>
          <OutcomeBar sl={o.sl_first} timeout={o.timeout} tp={o.tp_first} />
          <Fact k="Past cases" v={`${o.n}${o.n_effective ? ` (${o.n_effective} non-overlapping)` : ''}`} />
          <Fact
            k="Period"
            v={
              e
                ? `${monthYear(e.test_window.from_ts)} – ${monthYear(e.test_window.to_ts)} · ${e.state === 'LOCKED_FINAL' ? SEGMENT_TEXT[e.test_window.segment] : 'train and validation, descriptive only'}`
                : (setupPeriod ?? 'train and validation')
            }
          />
          {e ? (
            <>
              <Fact
                k="Net result after costs"
                v={
                  e.net_expectancy_r
                    ? `${e.net_expectancy_r.point.toFixed(2)}R (${Math.round(e.net_expectancy_r.ci_level * 100)}% interval ${e.net_expectancy_r.lo.toFixed(2)} to ${e.net_expectancy_r.hi.toFixed(2)})`
                    : 'not available: the sealed final test was not run'
                }
              />
              <Fact
                k="Costs modelled"
                v={`fee ${e.costs.fee_bps_per_side} bp + slippage ${e.costs.slippage_bps_per_side} bp per side${e.costs.half_spread_bps !== undefined ? `, half-spread ${e.costs.half_spread_bps} bp` : ''}`}
              />
              {e.same_bar_rule === 'STOP_FIRST' ? <Fact k="Same-hour tie" v="the stop counts first" /> : null}
              {e.grade_basis && GRADE_BASIS_TEXT[e.grade_basis] ? (
                <T variant="small">{GRADE_BASIS_TEXT[e.grade_basis]}</T>
              ) : null}
            </>
          ) : null}
          <T variant="micro">Observed fractions from history, not a probability for this trigger.</T>
        </>
      ) : !ev.isLoading ? (
        <T variant="small">No past-case record is available for this rule on this asset.</T>
      ) : null}
      {ev.isError ? (
        <T
          tone={color.amberInk}
          variant="micro"
        >{`Detailed evidence could not be loaded (${plainApiError(ev.error)}).`}</T>
      ) : null}
    </Card>
  )
}

// Live record of this rule: every trigger is stored with a hash when published and resolved later from real candles.
function ForwardRecord({ group, signals }: { group: SignalGroup; signals: SignalRecord[] }) {
  const rules = new Set(group.variants.map((v) => v.rule_id))
  const rows = signals
    .filter((s) => s.market_id === group.market_id && rules.has(s.rule_id) && s.status === 'RESOLVED')
    .sort((a, b) => (b.resolved_ts ?? 0) - (a.resolved_ts ?? 0))
  const shown = rows.slice(0, 6)
  return (
    <Card>
      <T accessibilityRole="header" variant="bodyStrong">
        Live record for this rule
      </T>
      <T variant="small">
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
          <T variant="micro">{`${rows.length} resolved in the latest 200 signals loaded.`}</T>
        </>
      ) : (
        <T variant="small">No live trigger of this rule has resolved yet.</T>
      )}
      <T selectable variant="mono">{`record hash ${group.variants[0]!.record_hash.slice(0, 16)}…`}</T>
    </Card>
  )
}

function ForwardRow({ signal }: { signal: SignalRecord }) {
  const res = signal.resolution
  const cfg = {
    GAP: { icon: 'triangle-alert' as IconName, tone: color.inkMuted },
    NO_FILL: { icon: 'ban' as IconName, tone: color.inkMuted },
    SL: { icon: 'octagon' as IconName, tone: color.coralInk },
    TIMEOUT: { icon: 'clock' as IconName, tone: color.inkMuted },
    TP: { icon: 'target' as IconName, tone: color.brand },
  }[res ?? 'TIMEOUT']
  const net = netRText(signal.net_r)
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 44 }}>
      <Icon name={cfg.icon} size={16} tone={cfg.tone} />
      <View style={{ flex: 1 }}>
        <T tone={color.ink} variant="small">
          {res ? RESOLUTION_TEXT[res].short : 'Resolved'}
        </T>
        <T variant="micro">{`Triggered ${utcShort(signal.trigger_close_ts ?? signal.data_cutoff_ts)} UTC · ${signal.rule_id ?? ''}`}</T>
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
function SignalChart({ signal, candlesQuery }: { signal: SignalRecord; candlesQuery: ReturnType<typeof useCandles> }) {
  const marketId = signal.market_id
  const quote = useQuote(marketId)
  const ev = useEvidence(evidenceIdFor(signal))
  const all = candlesQuery.data?.candles
  const rule = ruleLineFor(signal.rule_id)
  const anchor = useMemo(() => planAnchor(signal), [signal])
  const band = ev.data?.forward_band ?? signal.forward_band ?? null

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

  const total = ev.data?.past_triggers_total
  const markerCount = overlays?.markers.length ?? 0

  return (
    <Card style={{ paddingHorizontal: 12, paddingTop: 16 }}>
      <View style={{ paddingHorizontal: 4 }}>
        <T accessibilityRole="header" variant="bodyStrong">
          On the chart
        </T>
      </View>
      {payload ? (
        <TvChart
          accessibilityLabel={`${marketId} hourly chart with the plan levels${rule ? `, the ${RULE_LINES[rule].short} line` : ''}${overlays?.bandPts ? ' and a band of how price moved after past triggers. Not a forecast' : ''}.`}
          height={320}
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
        <View style={{ backgroundColor: color.grey50, borderRadius: 12, height: 320 }} />
      )}
      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Key swatch={color.brand} text="Target and the time-limit box" />
        <Key swatch={color.coralInk} text="Stop" />
        {rule ? (
          <Key swatch={RULE_LINES[rule].color} text={`${RULE_LINES[rule].label}, computed from CoinGecko history`} />
        ) : null}
        {band && overlays?.bandPts ? (
          <Key swatch={color.amber} text={bandLabel(band)} />
        ) : ev.isLoading ? (
          <T variant="micro">Loading the past-trigger band…</T>
        ) : (
          <T variant="micro">No past-trigger band is available for this rule.</T>
        )}
        {markerCount ? (
          <Key
            swatch={color.flat}
            text={`Dots: ${markerCount} past triggers on these candles by outcome (target first, stop first, timeout).`}
          />
        ) : total ? (
          <T variant="micro">
            {`The ${total} past triggers behind the evidence (${ev.data ? `${monthYear(ev.data.test_window.from_ts)} – ${monthYear(ev.data.test_window.to_ts)}` : 'development history'}) are earlier than the candles on this chart, so no dots are drawn.`}
          </T>
        ) : null}
        {anchor?.provisional ? (
          <T tone={color.amberInk} variant="micro">
            The entry bar has not opened yet, so the plan is drawn from the trigger close. It moves to the real entry
            once that hour opens.
          </T>
        ) : null}
        {ev.isError ? (
          <T
            tone={color.amberInk}
            variant="micro"
          >{`Past-trigger overlays could not be loaded (${plainApiError(ev.error)}).`}</T>
        ) : null}
        <T variant="micro">Chart by TradingView Lightweight Charts™ on CoinGecko hourly data.</T>
      </View>
    </Card>
  )
}

function Key({ swatch, text }: { swatch: string; text: string }) {
  return (
    <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: 8 }}>
      <View style={{ backgroundColor: swatch, borderRadius: 3, height: 10, marginTop: 4, width: 10 }} />
      <T style={{ flex: 1 }} variant="small">
        {text}
      </T>
    </View>
  )
}
