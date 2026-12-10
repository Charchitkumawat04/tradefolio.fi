import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'

import { computeRuleLine, RULE_LINES, type RuleLineKey } from '@/features/charts/rule-lines'
import { fixtureMarkers, toChartCandles } from '@/features/charts/tv/overlays'
import { type ChartPayload, TvChart } from '@/features/charts/tv/tv-chart'
import { chartSummary, seriesStats } from '@/features/charts/summary'
import { ago, assetName, pct, usd, utcDate, utcShort } from '@/features/data/format'
import { useCandles, useMarkets, useNow, useQuote } from '@/features/data/hooks'
import { ChangeBadge } from '@/features/discover/market-card'
import { SwapEntry } from '@/features/signals/signal-card'
import { color } from '@/theme/tokens'
import {
  Attribution,
  Button,
  Card,
  Chip,
  Divider,
  Icon,
  IconTile,
  LiveDot,
  Notice,
  Screen,
  Segmented,
  Skeleton,
  Tag,
} from '@/ui/primitives'
import { T } from '@/ui/text'

const RANGES = [
  { bars: 24, key: '1D', label: '1D' },
  { bars: 72, key: '3D', label: '3D' },
  { bars: 168, key: '1W', label: '1W' },
  { bars: 500, key: '3W', label: '3W' },
] as const
type RangeKey = (typeof RANGES)[number]['key']

export function BackButton({ label = 'Back' }: { label?: string }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))}
      style={{
        alignItems: 'center',
        backgroundColor: color.white,
        borderColor: color.hairline,
        borderRadius: 100,
        borderWidth: 1,
        height: 44,
        justifyContent: 'center',
        width: 44,
      }}
    >
      <Icon name="arrow-left" size={20} />
    </Pressable>
  )
}

export function MarketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [range, setRange] = useState<RangeKey>('3D')
  const bars = RANGES.find((r) => r.key === range)?.bars ?? 72
  const markets = useMarkets()
  const market = markets.data?.find((m) => m.id === id)
  const [rule, setRule] = useState<RuleLineKey | null>(null)
  const [showMarkers, setShowMarkers] = useState(false)
  // Always fetch the full window (500 bars): rule lines need warm-up history; the range only sets what is visible.
  const candles = useCandles(id, 500)
  const quote = useQuote(id)
  const now = useNow(15_000)

  const base = market?.base ?? id.split('-')[0]
  const pair = `${base} / USD`
  const all = candles.data?.candles ?? []
  const series = all.slice(-bars)
  const stats = seriesStats(series)
  const last = series.at(-1)
  const stale = !!market?.freshness.stale
  const live = quote.data ? { price: quote.data.price, stale: quote.data.stale } : null
  const summary = chartSummary(pair, series, live)
  const payload = useMemo<ChartPayload>(
    () => ({
      candles: toChartCandles(all),
      live: live ? { price: live.price / 1e6, stale: live.stale } : null,
      markers: showMarkers ? fixtureMarkers(all) : [],
      ruleLines: rule ? [{ color: RULE_LINES[rule].color, points: computeRuleLine(all, rule) }] : [],
      visibleBars: bars,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, live?.price, live?.stale, rule, showMarkers, bars],
  )

  return (
    <Screen
      header={
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <BackButton label="Back to Discover" />
          <IconTile label={base[0]} size={36} />
          <View style={{ flex: 1 }}>
            <T variant="small">{`${pair} · hourly`}</T>
            <T accessibilityRole="header" variant="cardTitle">
              {assetName(base)}
            </T>
          </View>
          {stale ? <Tag label="Stale" /> : null}
        </View>
      }
    >
      <View style={{ gap: 8 }}>
        {quote.data ? (
          <T accessibilityLabel={`Latest price ${usd(quote.data.price)}`} variant="price">
            {usd(quote.data.price)}
          </T>
        ) : last ? (
          <T variant="price">{usd(last.c)}</T>
        ) : (
          <Skeleton height={40} style={{ width: 180 }} />
        )}
        <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {quote.data ? <ChangeBadge bp={quote.data.change_24h_bp} size="large" /> : null}
          {quote.data ? (
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
              <LiveDot stale={quote.data.stale} />
              <T variant="small" tone={quote.data.stale ? color.amberInk : color.inkMuted}>
                {quote.data.stale
                  ? `Quote stale · source updated ${ago(now - quote.data.source_updated_ts)}`
                  : `Live quote · updated ${ago(now - quote.data.source_updated_ts)}`}
              </T>
            </View>
          ) : quote.isError ? (
            <T variant="small" tone={color.amberInk}>
              Live quote unavailable · showing last hourly close
            </T>
          ) : null}
        </View>
      </View>

      <SwapEntry base={base} market={id} />

      <Segmented
        accessibilityLabel="Chart range"
        onChange={setRange}
        options={RANGES.map((r) => ({ key: r.key, label: r.label }))}
        value={range}
      />

      <Card style={{ paddingHorizontal: 12, paddingTop: 16 }}>
        {candles.isLoading ? (
          <Skeleton height={260} />
        ) : candles.isError ? (
          <Notice
            action={<Button icon="refresh-cw" label="Retry" onPress={() => void candles.refetch()} variant="light" />}
            body={(candles.error as Error).message}
            icon="wifi-off"
            title="Candles unavailable"
            tone="danger"
          />
        ) : (
          <TvChart accessibilityLabel={summary} height={300} payload={payload} />
        )}
        <View style={{ gap: 6, paddingHorizontal: 4 }}>
          <T variant="micro">Overlay</T>
          <ScrollView contentContainerStyle={{ gap: 6 }} horizontal showsHorizontalScrollIndicator={false}>
            <Chip label="None" onPress={() => setRule(null)} selected={rule === null} />
            {(Object.keys(RULE_LINES) as RuleLineKey[]).map((k) => (
              <Chip key={k} label={RULE_LINES[k].short} onPress={() => setRule(k)} selected={rule === k} />
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row' }}>
            <Chip
              accessibilityLabel="Past-trigger markers, fixture"
              label="Past triggers · fixture"
              onPress={() => setShowMarkers((v) => !v)}
              selected={showMarkers}
            />
          </View>
        </View>
        <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 4 }}>
          <Legend swatch={color.up} text="Close ≥ open" />
          <Legend swatch={color.down} text="Close < open" />
          {live ? (
            <Legend dashed swatch={live.stale ? color.amberInk : color.brand} text="Live quote (not a candle)" />
          ) : null}
          {rule ? (
            <Legend swatch={RULE_LINES[rule].color} text={`${RULE_LINES[rule].label}, from CoinGecko history`} />
          ) : null}
          {showMarkers ? <Legend swatch={color.brand} text="Target first" /> : null}
          {showMarkers ? <Legend swatch={color.coralInk} text="Stop first" /> : null}
          {showMarkers ? <Legend swatch={color.flat} text="Timeout" /> : null}
        </View>
        {showMarkers ? (
          <T style={{ paddingHorizontal: 4 }} tone={color.amberInk} variant="micro">
            Fixture: marker positions are layout placeholders, not past triggers. Real markers arrive with the evidence
            files.
          </T>
        ) : null}
        <T style={{ paddingHorizontal: 4 }} variant="micro">
          Chart by TradingView Lightweight Charts™ on CoinGecko hourly data.
        </T>
      </Card>

      {stats ? (
        <Card>
          <T accessibilityRole="header" variant="bodyStrong">
            {`Last ${series.length} hours`}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
            <Stat label="Open" value={usd(stats.open)} />
            <Stat label="Close" value={usd(stats.close)} />
            <Stat label="High" value={usd(stats.high)} />
            <Stat label="Low" value={usd(stats.low)} />
            <Stat label="Change" value={pct(stats.changePct)} />
            <Stat label="Range" value={`${pct(((stats.high - stats.low) / stats.low) * 100).replace('+', '')}`} />
          </View>
          <Divider />
          <T variant="small">{summary}</T>
        </Card>
      ) : null}

      <Card tone="tint">
        <T accessibilityRole="header" variant="bodyStrong">
          Data and freshness
        </T>
        {market ? (
          <View style={{ gap: 6 }}>
            <Fact
              k="Last completed bar"
              v={`${utcShort(market.freshness.last_bar_close_ts)} UTC (${ago(now - market.freshness.last_bar_close_ts)})`}
            />
            <Fact k="Stored history" v={`${market.coverage.bars} bars from ${utcDate(market.coverage.first_ts)}`} />
            <Fact k="Missing bars" v={`${market.coverage.missing_bars}`} />
            <Fact k="Price kind" v="Aggregated index, not executable" />
          </View>
        ) : null}
        <T variant="small">
          The forming hour is never drawn. The dashed line is CoinGecko&apos;s latest price for the live edge; it is
          never used to fill paper orders.
        </T>
        <Attribution
          text={market?.source.attribution ?? 'Data provided by CoinGecko'}
          url={market?.source.attribution_url}
        />
      </Card>
    </Screen>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2, width: '33.33%' }}>
      <T variant="eyebrow" style={{ fontSize: 10 }} tone={color.inkMuted}>
        {label}
      </T>
      <T variant="bodyStrong">{value}</T>
    </View>
  )
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
      <T variant="small">{k}</T>
      <T variant="small" tone={color.ink}>
        {v}
      </T>
    </View>
  )
}

function Legend({ swatch, text, dashed }: { swatch: string; text: string; dashed?: boolean }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
      <View
        style={{
          backgroundColor: dashed ? 'transparent' : swatch,
          borderColor: swatch,
          borderRadius: 2,
          borderStyle: dashed ? 'dashed' : 'solid',
          borderWidth: dashed ? 1 : 0,
          height: dashed ? 2 : 10,
          width: dashed ? 14 : 8,
        }}
      />
      <T variant="micro">{text}</T>
    </View>
  )
}
