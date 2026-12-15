import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'

import { CheckRow } from '@/features/capital/ui'
import { TvChart } from '@/features/charts/tv/tv-chart'
import { MARKET_IDS } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { utcShort } from '@/features/data/format'
import { useCandles, useMarkets } from '@/features/data/hooks'
import { type AssetId, getLocal, setLocal, useLocal } from '@/features/local/local-store'
import { color, radius, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Attribution, Button, Divider, FooterGlass, Notice, Screen, Segmented, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

import { examplePayload, lessonExample, plainWindow } from './examples'
import {
  CHECKLIST,
  checklistCount,
  type ChartKind,
  HYPOTHETICAL,
  LESSON_NOTICE,
  LESSONS,
  lessonByN,
  MARKING_NOTE,
  MINDSET_COLUMNS,
  MINDSET_ROWS,
  NEXT,
  noExample,
  ORDER_FLOW_EXAMPLE,
  PREVIOUS,
  RESET,
  structureLine,
} from './lessons'

// T-PD-24 §2.2–2.6: one lesson. Title, short paragraphs, the chart with its markings (real completed hourly candles,
// marked by detect.ts), the legend, the Mindset line and the notice. Previous and Next sit above the tab bar.
// T-PD-25: the text, the chart, the example and the Mindset line are each a card; Previous and Next stand on glass.

const CHART_MARKETS: AssetId[] = ['BTC', 'SOL', 'ETH']

export function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const n = Number(id)
  const lesson = lessonByN(n)

  useEffect(() => {
    const read = getLocal().learnRead
    if (lesson && !read.includes(lesson.n)) setLocal({ learnRead: [...read, lesson.n] })
  }, [lesson])

  if (!lesson) {
    return (
      <Screen>
        <Notice icon="book-open" title="This lesson does not exist." />
      </Screen>
    )
  }
  const prev = lessonByN(n - 1)
  const next = lessonByN(n + 1)
  const go = (to: number) => router.replace({ params: { id: String(to) }, pathname: '/play/learn/[id]' })
  const footer = (
    <FooterGlass style={{ flexDirection: 'row', gap: space[3] }}>
      {prev ? <Button label={PREVIOUS} onPress={() => go(prev.n)} style={{ flex: 1 }} variant="secondary" /> : null}
      {next ? <Button label={NEXT} onPress={() => go(next.n)} style={{ flex: 1 }} variant="primary" /> : null}
    </FooterGlass>
  )

  return (
    <Screen footer={footer}>
      <View style={{ gap: space[1] }}>
        <T variant="meta">{`Lesson ${lesson.n} of ${LESSONS.length}`}</T>
        <T accessibilityRole="header" variant="claimLarge">
          {lesson.title}
        </T>
      </View>
      {lesson.paragraphs.length ? (
        <Card gap={space[3]}>
          {lesson.paragraphs.map((p) => (
            <T key={p} variant="body">
              {p}
            </T>
          ))}
        </Card>
      ) : null}
      {lesson.chart ? (
        <Card>
          <LessonChart kind={lesson.chart} legend={lesson.legend} />
        </Card>
      ) : null}
      {lesson.n === 6 ? <OrderFlowExample /> : null}
      {lesson.n === 7 ? (
        <Card>
          <Checklist />
        </Card>
      ) : null}
      {lesson.n === 8 ? (
        <Card>
          <BeforeAfter />
        </Card>
      ) : null}
      {lesson.mindset ? (
        <View style={{ backgroundColor: color.brandTint, borderRadius: radius.card, gap: 4, padding: space[4] }}>
          <T variant="noteStrong">Mindset</T>
          <T variant="note">{lesson.mindset}</T>
        </View>
      ) : null}
      <T variant="notice">{LESSON_NOTICE}</T>
    </Screen>
  )
}

function LessonChart({ kind, legend }: { kind: ChartKind; legend: string[] }) {
  const [asset, setAsset] = useState<AssetId>('BTC')
  const marketId = MARKET_IDS[asset]
  const candles = useCandles(marketId, 500)
  const markets = useMarkets()
  const market = markets.data?.find((m) => m.id === marketId)
  const data = useMemo(() => candles.data?.candles ?? [], [candles.data])
  const ex = useMemo(() => (data.length ? lessonExample(kind, data) : null), [kind, data])
  const w = ex ?? plainWindow(data.length)
  const payload = useMemo(() => examplePayload(data, w, ex), [data, w.from, w.to, ex]) // eslint-disable-line react-hooks/exhaustive-deps
  const first = data[w.from]
  const last = data[w.to]

  return (
    <View style={{ gap: space[3] }}>
      <Segmented
        accessibilityLabel="Market"
        onChange={setAsset}
        options={CHART_MARKETS.map((a) => ({ key: a, label: a }))}
        value={asset}
      />
      {candles.isLoading ? (
        <Skeleton height={280} />
      ) : candles.isError || !first || !last ? (
        <Notice
          action={<Button icon="refresh-cw" label="Retry" onPress={() => void candles.refetch()} variant="secondary" />}
          body={candles.isError ? plainApiError(candles.error) : undefined}
          icon="wifi-off"
          title="Candles unavailable"
          tone="danger"
        />
      ) : (
        <View style={{ gap: space[2] }}>
          {kind === 'structure' && ex?.structure ? <T variant="body">{structureLine(ex.structure)}</T> : null}
          {ex ? null : <T variant="noteStrong">{noExample(asset)}</T>}
          <TvChart
            accessibilityLabel={`${asset} hourly candles${ex ? ' with markings' : ''}, ${utcShort(first.open_ts)} to ${utcShort(last.close_ts)} UTC`}
            height={280}
            hint={false}
            payload={payload}
          />
          <T variant="meta">{`${asset} / USD · hourly · ${utcShort(first.open_ts)} – ${utcShort(last.close_ts)} UTC`}</T>
          {market?.freshness.stale ? (
            <T tone={color.warn} variant="meta">
              {`Stale: the latest completed candle closed ${utcShort(market.freshness.last_bar_close_ts)} UTC.`}
            </T>
          ) : null}
        </View>
      )}
      <View style={{ gap: space[2] }}>
        {legend.map((l) => (
          <T key={l} variant="note">
            {l}
          </T>
        ))}
        <T variant="meta">{MARKING_NOTE}</T>
        <Attribution
          text={market?.source.attribution ?? 'Data provided by CoinGecko'}
          url={market?.source.attribution_url}
        />
      </View>
    </View>
  )
}

function OrderFlowExample() {
  return (
    <Card>
      <T variant="noteStrong">{HYPOTHETICAL}</T>
      {ORDER_FLOW_EXAMPLE.map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T variant="note">{k}</T>
          <T variant="mono">{v}</T>
        </View>
      ))}
    </Card>
  )
}

function Checklist() {
  const { learnChecklist } = useLocal()
  const toggle = (i: number, on: boolean) =>
    setLocal({ learnChecklist: on ? [...learnChecklist.filter((x) => x !== i), i] : learnChecklist.filter((x) => x !== i) })
  return (
    <View style={{ gap: space[1] }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
        <T accessibilityLiveRegion="polite" variant="noteStrong">
          {checklistCount(learnChecklist.length)}
        </T>
        <Button label={RESET} onPress={() => setLocal({ learnChecklist: [] })} variant="text" />
      </View>
      {CHECKLIST.map((item, i) => (
        <CheckRow checked={learnChecklist.includes(i)} key={item} label={item} onChange={(on) => toggle(i, on)} />
      ))}
    </View>
  )
}

function BeforeAfter() {
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        {MINDSET_COLUMNS.map((c) => (
          <T key={c} style={{ flex: 1 }} variant="noteStrong">
            {c}
          </T>
        ))}
      </View>
      {MINDSET_ROWS.map(([before, after]) => (
        <View key={before} style={{ gap: space[2] }}>
          <Divider />
          <View accessibilityLabel={`Before: ${before} After: ${after}`} accessible style={{ flexDirection: 'row', gap: space[3] }}>
            <T style={{ flex: 1 }} tone={color.muted} variant="note">
              {before}
            </T>
            <T style={{ flex: 1 }} variant="note">
              {after}
            </T>
          </View>
        </View>
      ))}
    </View>
  )
}
