import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, View } from 'react-native'
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview'


import { color, radius } from '@/theme/tokens'
import { T } from '@/ui/text'

import { buildChartHtml } from './chart-html'

// The package's class typing is `WebViewProps & P` with P = undefined, which collapses to never; pin P to {}.
type ChartWebView = WebView<object>

// Full market / signal chart on TradingView Lightweight Charts (ADR 0005). Prices in the payload are USD floats and
// times are bar OPEN times in UTC seconds. Card mini-charts stay SVG (features/charts/sparkline.tsx).

export interface ChartPayload {
  candles: { time: number; open: number; high: number; low: number; close: number }[]
  live?: { price: number; stale: boolean } | null
  visibleBars?: number
  futureBars?: number
  ruleLines?: { color: string; points: { time: number; value: number }[] }[]
  plan?: {
    lines: { price: number; kind: 'entry' | 'stop' | 'target'; title: string }[]
    box?: { from: number; to: number; top: number; bottom: number }
  } | null
  band?: { points: { time: number; p10: number; p50: number; p90: number }[] } | null
  markers?: { time: number; kind: 'TP' | 'SL' | 'TIMEOUT' }[]
  /**
   * T-PD-24 Learn markings, all from features/learn/detect.ts: text labels on candles, horizontal lines between two
   * times (levels, broken swings) and shaded zones (FVG, OB). Times are bar open times.
   */
  learn?: {
    labels: { time: number; text: string; above: boolean; color: string }[]
    lines: { from: number; to: number; price: number; color: string; dashed: boolean; title: string }[]
    zones: { from: number; to: number; top: number; bottom: number; fill: string; edge: string; title: string }[]
  } | null
}

type Bar = { time: number; o: number; h: number; l: number; c: number }

let cachedHtml: string | null = null

export function TvChart({
  payload,
  height = 300,
  accessibilityLabel,
  hint = true,
}: {
  payload: ChartPayload
  height?: number
  accessibilityLabel: string
  /**
   * The touch instructions above the chart. Off on the evidence screen (SIMPLE_CHANGES.md §2.2: no instructions above
   * the chart; they are in "Chart key"); the candle read-out then shows under the chart while a candle is held, so the
   * chart itself never moves under the finger.
   */
  hint?: boolean
}) {
  const ref = useRef<ChartWebView>(null)
  const [ready, setReady] = useState(false)
  const [bar, setBar] = useState<Bar | null>(null)
  const html = useMemo(() => (cachedHtml ??= buildChartHtml()), [])
  const json = useMemo(() => JSON.stringify(payload), [payload])
  const latest = useRef(json)
  useEffect(() => {
    latest.current = json
  }, [json])

  function send(data: string) {
    ref.current?.injectJavaScript(`window.__tf && window.__tf.set(${data}); true;`)
  }

  useEffect(() => {
    if (ready) send(json)
  }, [ready, json])

  function onMessage(e: WebViewMessageEvent) {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type: string; bar?: Bar | null }
      if (m.type === 'ready') {
        // Every (re)load of the chart document asks for data, including after a renderer restart.
        setReady(true)
        send(latest.current)
      }
      if (m.type === 'crosshair') setBar(m.bar ?? null)
    } catch {
      // ignore malformed messages
    }
  }

  const readout = bar ? (
    <T variant="mono">{`${new Date(bar.time * 1000).toISOString().slice(5, 16).replace('T', ' ')} UTC  O ${fmt(bar.o)}  H ${fmt(bar.h)}  L ${fmt(bar.l)}  C ${fmt(bar.c)}`}</T>
  ) : hint ? (
    <T variant="meta">Drag to pan, pinch to zoom, touch and hold to read a candle. Times are UTC.</T>
  ) : null
  const readoutRow = (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, minHeight: hint ? 18 : 0 }}>
      {readout}
    </View>
  )
  return (
    <View style={{ gap: 8 }}>
      {hint ? readoutRow : null}
      <View
        accessibilityLabel={accessibilityLabel}
        accessible
        style={{ borderRadius: radius.sm, height, overflow: 'hidden' }}
      >
        <WebView<object>
          allowFileAccess={false}
          androidLayerType="hardware"
          javaScriptEnabled
          onMessage={onMessage}
          onRenderProcessGone={() => ref.current?.reload()}
          onShouldStartLoadWithRequest={(req: WebViewNavigation) => {
            if (req.url === 'about:blank' || req.url.startsWith('data:')) return true
            // The TradingView attribution logo (licence requirement) opens in the system browser, never in the chart.
            if (req.url.startsWith('https://www.tradingview.com')) void Linking.openURL(req.url)
            return false
          }}
          originWhitelist={['about:blank', 'data:*']}
          overScrollMode="never"
          ref={ref}
          scrollEnabled={false}
          setSupportMultipleWindows={false}
          source={{ baseUrl: 'about:blank', html }}
          style={{ backgroundColor: color.paper }}
        />
      </View>
      {hint ? null : readoutRow}
    </View>
  )
}

function fmt(p: number) {
  const d = p >= 1000 ? 0 : p >= 10 ? 2 : 4
  return `$${p.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })}`
}
