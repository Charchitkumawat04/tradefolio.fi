import { router, useLocalSearchParams } from 'expo-router'
import { useMemo } from 'react'
import { View } from 'react-native'

import { computeRuleLine, RULE_LINES, ruleLineFor } from '@/features/charts/rule-lines'
import { BAND_LABEL, fixtureBand, fixtureMarkers, HOUR, planOverlay, toChartCandles } from '@/features/charts/tv/overlays'
import { type ChartPayload, TvChart } from '@/features/charts/tv/tv-chart'
import { assetName, utcDate, utcShort, utcTime } from '@/features/data/format'
import { useCandles, useQuote } from '@/features/data/hooks'
import { BackButton } from '@/features/discover/market-screen'
import { OutcomeBar } from '@/features/discover/setup-feed'
import { GradeBadge, pctLevel } from '@/features/signals/signal-card'
import { FIXTURE_FORWARD, FIXTURE_SIGNALS } from '@/features/signals/signal-fixtures'
import { type EvidenceGrade, GRADE, type IndicatorValue, SIGNAL_NOTICE } from '@/features/signals/signal-types'
import { color } from '@/theme/tokens'
import { Button, Card, Divider, Icon, type IconName, IconTile, Notice, Screen, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

const GRADE_TEXT: Record<EvidenceGrade, string> = {
  EVIDENCE_QUALIFIED: 'Evidence-qualified means the rule passed the publication bar for this asset in the sealed test: enough trades, an interval above zero after costs, and positive in every third of the test period.',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence means too few trades or incomplete data to judge the rule on this asset. The trigger is shown for context only.',
  NO_EDGE: 'No edge after costs means the rule was tested and did not show a reliable edge after costs. The trigger is shown for transparency, not as a signal to act on.',
  PENDING: 'Evaluation pending means the locked evaluation has not run yet for this rule. Until it does, there is no evidence either way.',
}

const INDICATORS: { key: keyof NonNullable<(typeof FIXTURE_SIGNALS)[number]['indicators']>; label: string; fmt: (v: number) => string }[] = [
  { fmt: (v) => v.toFixed(0), key: 'rsi_14', label: 'RSI (14)' },
  { fmt: (v) => `${v.toFixed(1)}% of price`, key: 'atr_14_pct', label: 'ATR (14)' },
  { fmt: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`, key: 'dist_mean_24h_pct', label: 'Price vs 24h mean' },
  { fmt: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`, key: 'dist_mean_72h_pct', label: 'Price vs 72h mean' },
  { fmt: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`, key: 'dist_mean_168h_pct', label: 'Price vs 168h mean' },
  { fmt: (v) => `${v.toFixed(0)}% annualised`, key: 'realized_vol_24h', label: 'Realised vol (24h)' },
]

export function SignalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const s = FIXTURE_SIGNALS.find((x) => x.id === id)
  if (!s) {
    return (
      <Screen header={<BackButton />}>
        <Notice body="This signal is not available." icon="circle-alert" title="Signal not found" />
      </Screen>
    )
  }
  const fixture = true // only fixtures exist until /v1/signals v0.3 (T-A4-03)
  const grade = s.evidence_grade ?? 'PENDING'
  const g = GRADE[grade]
  const baseAsset = s.market_id.split('-')[0]
  const trig = s.trigger_close_ts ?? s.data_cutoff_ts
  const localTime = new Date(trig * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <Screen
      header={
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <BackButton label="Back to Discover" />
          <IconTile label={baseAsset[0]} size={36} />
          <View style={{ flex: 1 }}>
            <T variant="small">{`${baseAsset} / USD · 1h · ${s.rule_id}`}</T>
            <T accessibilityRole="header" variant="cardTitle">
              {s.rule_name}
            </T>
          </View>
          {fixture ? <Tag label="Fixture" /> : null}
        </View>
      }
    >
      {fixture ? (
        <Notice
          body="Layout preview with placeholder numbers. Not market data and not an evaluation result."
          icon="info"
          title="Fixture signal"
          tone="warning"
        />
      ) : null}

      <View style={{ gap: 10 }}>
        <GradeBadge grade={grade} size="large" />
        <T variant="title">
          {`${g.kind} · long`}
          <T style={{ fontSize: 26 }} variant="serif">{` on ${assetName(baseAsset)}`}</T>
        </T>
        <T variant="small">{`Triggered at the ${utcShort(trig)} UTC close (${localTime} your time) · ${utcDate(trig)}`}</T>
        <T variant="body">{GRADE_TEXT[grade]}</T>
      </View>

      <SignalChart marketId={s.market_id} ruleId={s.rule_id} sl={s.sl_pct} tp={s.tp_pct} />

      <Card>
        <T accessibilityRole="header" variant="bodyStrong">
          The tested plan
        </T>
        {s.sl_pct && s.tp_pct ? <Ladder entryTs={s.reference_entry_ts} sl={s.sl_pct} tp={s.tp_pct} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Tag label={`Time limit ${s.horizon_bars}h`} tone="grey" />
          <Tag label="Long only · 1×" tone="grey" />
          <Tag label="Fees + slippage modelled" tone="grey" />
        </View>
        <T variant="small">
          Levels are relative to the reference entry, the next hourly open after the signal. Your own fill in another app will
          differ, and acting earlier than that open is not what was tested.
        </T>
      </Card>

      <Card>
        <T accessibilityRole="header" variant="bodyStrong">
          How this rule did in the past
        </T>
        {s.outcomes ? (
          <>
            <OutcomeBar sl={s.outcomes.sl_first} timeout={s.outcomes.timeout} tp={s.outcomes.tp_first} />
            <Fact k="Trades in the test" v={`${s.outcomes.n}${s.outcomes.n_effective ? ` (${s.outcomes.n_effective} non-overlapping)` : ''}`} />
            <Fact k="Net result after costs" v={fixture ? 'shown after the locked run' : '—'} />
            <Fact k="Uncertainty (95% interval)" v={fixture ? 'shown after the locked run' : '—'} />
            <Fact k="Test period" v="1 Jul 2025 – 10 Dec 2026 (sealed)" />
            <T variant="micro">
              {`Observed fractions from history, not a probability for this trigger.${fixture ? ' Placeholder numbers.' : ''}`}
            </T>
          </>
        ) : (
          <T variant="small">No historical outcomes yet: the locked evaluation has not run for this rule.</T>
        )}
      </Card>

      <Card>
        <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
          <T accessibilityRole="header" variant="bodyStrong">
            Market context at the trigger
          </T>
          {fixture ? <Tag label="Fixture" /> : null}
        </View>
        <T variant="small">Descriptive only. These values do not make or change the signal and are not combined into a score.</T>
        {s.indicators ? (
          INDICATORS.map((ind) => {
            const v = s.indicators?.[ind.key]
            return v ? <IndicatorRow fmt={ind.fmt} key={ind.key} label={ind.label} value={v} /> : null
          })
        ) : (
          <T variant="small">Context values are not available for this trigger.</T>
        )}
      </Card>

      <Card>
        <T accessibilityRole="header" variant="bodyStrong">
          Forward record for this rule
        </T>
        <T variant="small">
          Every live trigger is stored with a hash when published and resolved later from real candles, losses included. It
          cannot be edited.
        </T>
        {FIXTURE_FORWARD.map((f, i) => (
          <View key={f.ts}>
            {i ? <Divider /> : null}
            <ForwardRow netR={f.net_r} resolution={f.resolution} ts={f.ts} />
          </View>
        ))}
        {fixture ? <T variant="micro">Placeholder rows. The real record starts when the live job ships.</T> : null}
      </Card>

      <Notice body={`${SIGNAL_NOTICE} tradefolio.fi never places, routes or signs a trade.`} icon="shield" title="Before you act" />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button
          icon="chart-candlestick"
          label={`${baseAsset} chart`}
          onPress={() => router.push({ params: { id: s.market_id }, pathname: '/discover/market/[id]' })}
          variant="light"
        />
        <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="light" />
      </View>
    </Screen>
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
        <LadderRow icon="log-in" label={entryTs ? `Entry ref. · ${utcTime(entryTs)} open` : 'Entry ref. · next open'} tone={color.ink} value="0.0%" />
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
        <View style={{ backgroundColor: color.brand300, borderRadius: 4, height: 6, width: `${Math.max(2, Math.min(100, value.pct_rank))}%` }} />
      </View>
      <T variant="micro">{`Percentile ${Math.round(value.pct_rank)} of its own history`}</T>
    </View>
  )
}

function ForwardRow({ resolution, ts, netR }: { resolution: 'TP' | 'SL' | 'TIMEOUT'; ts: number; netR: number }) {
  const cfg = {
    SL: { icon: 'octagon' as IconName, label: 'Stop hit first', tone: color.coralInk },
    TIMEOUT: { icon: 'clock' as IconName, label: 'Timed out', tone: color.inkMuted },
    TP: { icon: 'target' as IconName, label: 'Target hit first', tone: color.brand },
  }[resolution]
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 44 }}>
      <Icon name={cfg.icon} size={16} tone={cfg.tone} />
      <View style={{ flex: 1 }}>
        <T tone={color.ink} variant="small">
          {cfg.label}
        </T>
        <T variant="micro">{`Triggered ${utcShort(ts)} UTC`}</T>
      </View>
      <T tone={cfg.tone} variant="bodyStrong">{`${netR > 0 ? '+' : netR < 0 ? '−' : ''}${Math.abs(netR).toFixed(1)}R`}</T>
    </View>
  )
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
      <T variant="small">{k}</T>
      <T tone={color.ink} variant="small">
        {v}
      </T>
    </View>
  )
}


// Signal chart (ADR 0005 §3). Real: candles, live quote, the rule's own level line (engine). Fixture: the signal's
// anchor (the latest completed bar, so the plan reads as a live signal would), the outcome band and the markers.
function SignalChart({ marketId, ruleId, sl, tp }: { marketId: string; ruleId?: string; sl?: number | null; tp?: number | null }) {
  const candles = useCandles(marketId, 500)
  const quote = useQuote(marketId)
  const all = candles.data?.candles
  const rule = ruleLineFor(ruleId)
  const payload = useMemo<ChartPayload | null>(() => {
    if (!all?.length) return null
    const last = all[all.length - 1]!
    const entry = last.c / 1e6
    const entryTime = last.open_ts + HOUR
    return {
      band: fixtureBand(entry, entryTime),
      candles: toChartCandles(all),
      futureBars: 26,
      live: quote.data ? { price: quote.data.price / 1e6, stale: quote.data.stale } : null,
      markers: fixtureMarkers(all),
      plan: sl && tp ? planOverlay(entry, entryTime, sl, tp) : null,
      ruleLines: rule ? [{ color: RULE_LINES[rule].color, points: computeRuleLine(all, rule) }] : [],
      visibleBars: 72,
    }
  }, [all, quote.data, rule, sl, tp])

  return (
    <Card style={{ paddingHorizontal: 12, paddingTop: 16 }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <T accessibilityRole="header" variant="bodyStrong">
          On the chart
        </T>
        <Tag label="Fixture overlays" />
      </View>
      {payload ? (
        <TvChart
          accessibilityLabel={`${marketId} hourly chart with the plan levels, the ${rule ? RULE_LINES[rule].short : 'rule'} line and a past-trigger band. Overlays are fixtures.`}
          height={320}
          payload={payload}
        />
      ) : candles.isError ? (
        <Notice body="The chart needs the backend; the plan below still applies." icon="wifi-off" title="Chart unavailable" tone="warning" />
      ) : (
        <View style={{ backgroundColor: color.grey50, borderRadius: 12, height: 320 }} />
      )}
      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Key swatch={color.brand} text="Target and the 24 h limit box" />
        <Key swatch={color.coralInk} text="Stop" />
        {rule ? <Key swatch={RULE_LINES[rule].color} text={`${RULE_LINES[rule].label}, computed from CoinGecko history`} /> : null}
        <Key swatch={color.amber} text={BAND_LABEL('fixture')} />
        <Key swatch={color.flat} text="Dots: past triggers by outcome (target first, stop first, timeout). Fixture positions." />
        <T tone={color.amberInk} variant="micro">
          Fixture: the plan is anchored to the latest completed bar and the band and dots are placeholders until the evidence
          files exist. Candles and the rule line are real.
        </T>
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
