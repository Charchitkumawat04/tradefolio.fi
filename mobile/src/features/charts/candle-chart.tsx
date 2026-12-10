import { useMemo, useState } from 'react'
import { type GestureResponderEvent, View } from 'react-native'
import Svg, { Defs, G, Line, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg'

import type { Candle } from '@/features/data/api'
import { usd, utcShort } from '@/features/data/format'
import { color, font, radius } from '@/theme/tokens'
import { T } from '@/ui/text'

const AXIS_W = 58
const AXIS_H = 20

type XLabel = (c: Candle, index: number) => string

export interface CandleChartProps {
  candles: Candle[]
  height: number
  // Optional live edge from /quote: dashed line + pill. Never drawn as a candle.
  live?: { price: number; stale: boolean } | null
  // Challenge mode: reserve `hiddenBars` empty slots to the right of the cut-off.
  hiddenBars?: number
  // Reveal mode: candles after the cut-off, drawn into the reserved zone.
  future?: Candle[]
  mode?: 'candles' | 'line' | 'auto'
  xLabel?: XLabel
  accessibilityLabel: string
  scrub?: boolean
}

export function CandleChart({
  candles,
  height,
  live,
  hiddenBars = 0,
  future = [],
  mode = 'auto',
  xLabel = (c) => utcShort(c.close_ts),
  accessibilityLabel,
  scrub = true,
}: CandleChartProps) {
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)

  const all = useMemo(() => [...candles, ...future], [candles, future])
  const slots = candles.length + Math.max(hiddenBars, future.length)
  const plotW = Math.max(0, width - AXIS_W)
  const plotH = height - AXIS_H
  const asLine = mode === 'line' || (mode === 'auto' && slots > 200)

  const geo = useMemo(() => {
    if (!all.length || plotW <= 0) return null
    let hi = -Infinity
    let lo = Infinity
    for (const c of all) {
      if (c.h > hi) hi = c.h
      if (c.l < lo) lo = c.l
    }
    if (live) {
      hi = Math.max(hi, live.price)
      lo = Math.min(lo, live.price)
    }
    const pad = (hi - lo) * 0.08 || hi * 0.01
    hi += pad
    lo -= pad
    const slot = plotW / slots
    const y = (p: number) => ((hi - p) / (hi - lo)) * plotH
    const x = (i: number) => i * slot + slot / 2
    const ticks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * (k + 0.5)) / 4)
    return { hi, lo, slot, ticks, x, y }
  }, [all, live, plotH, plotW, slots])

  function onTouch(e: GestureResponderEvent) {
    if (!geo || !scrub) return
    const i = Math.floor(e.nativeEvent.locationX / geo.slot)
    setActive(i >= 0 && i < all.length ? i : null)
  }

  const cutX = geo && hiddenBars ? candles.length * geo.slot : null
  const activeCandle = active !== null ? all[active] : null

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessible
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, width: '100%' }}
    >
      {geo ? (
        <>
          <View
            onMoveShouldSetResponder={() => scrub}
            onResponderGrant={onTouch}
            onResponderMove={onTouch}
            onResponderRelease={() => setActive(null)}
            onResponderTerminate={() => setActive(null)}
            onStartShouldSetResponder={() => scrub}
            style={{ height: plotH, left: 0, position: 'absolute', top: 0, width: plotW }}
          >
            <Svg height={plotH} width={plotW}>
              <Defs>
                <LinearGradient id="area" x1="0" x2="0" y1="0" y2="1">
                  <Stop offset="0" stopColor="rgb(22,122,95)" stopOpacity={0.28} />
                  <Stop offset="1" stopColor="rgb(22,122,95)" stopOpacity={0.01} />
                </LinearGradient>
                <Pattern height={8} id="hatch" patternTransform="rotate(45)" patternUnits="userSpaceOnUse" width={8}>
                  <Line stroke={color.grey100} strokeWidth={3} x1={0} x2={0} y1={0} y2={8} />
                </Pattern>
              </Defs>
              {geo.ticks.map((t) => (
                <Line
                  key={t}
                  stroke={color.hairline}
                  strokeDasharray="3 4"
                  x1={0}
                  x2={plotW}
                  y1={geo.y(t)}
                  y2={geo.y(t)}
                />
              ))}
              {cutX !== null && !future.length ? (
                <Rect fill="url(#hatch)" height={plotH} width={plotW - cutX} x={cutX} y={0} />
              ) : null}
              {cutX !== null && future.length ? (
                <Rect fill={color.mint100} height={plotH} opacity={0.6} width={plotW - cutX} x={cutX} y={0} />
              ) : null}
              {asLine ? (
                <LineSeries candles={all} geo={geo} plotH={plotH} />
              ) : (
                <G>
                  {all.map((c, i) => {
                    const up = c.c >= c.o
                    const fill = up ? color.up : color.down
                    const bw = Math.max(1, geo.slot * 0.64)
                    const top = geo.y(Math.max(c.o, c.c))
                    const bh = Math.max(1, Math.abs(geo.y(c.o) - geo.y(c.c)))
                    const isFuture = i >= candles.length
                    return (
                      <G key={c.open_ts} opacity={isFuture ? 1 : future.length ? 0.55 : 1}>
                        <Line stroke={fill} strokeWidth={1} x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(c.h)} y2={geo.y(c.l)} />
                        <Rect fill={fill} height={bh} rx={Math.min(1.5, bw / 3)} width={bw} x={geo.x(i) - bw / 2} y={top} />
                      </G>
                    )
                  })}
                </G>
              )}
              {cutX !== null ? (
                <Line stroke={color.ink} strokeDasharray="4 4" strokeWidth={1} x1={cutX} x2={cutX} y1={0} y2={plotH} />
              ) : null}
              {live ? (
                <Line
                  stroke={live.stale ? color.amberInk : color.brand}
                  strokeDasharray="5 4"
                  strokeWidth={1.2}
                  x1={0}
                  x2={plotW}
                  y1={geo.y(live.price)}
                  y2={geo.y(live.price)}
                />
              ) : null}
              {active !== null ? (
                <Line stroke={color.ink} strokeOpacity={0.4} strokeWidth={1} x1={geo.x(active)} x2={geo.x(active)} y1={0} y2={plotH} />
              ) : null}
            </Svg>
          </View>
          {/* right axis: RN text so fonts and system font scale apply */}
          {geo.ticks.map((t) => (
            <T
              key={`l${t}`}
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              variant="mono"
              style={{ fontSize: 10, left: plotW + 6, position: 'absolute', top: geo.y(t) - 7, width: AXIS_W - 6 }}
            >
              {usd(t)}
            </T>
          ))}
          {live ? (
            <View
              style={{
                backgroundColor: live.stale ? color.amberInk : color.brand,
                borderRadius: radius.chip,
                left: plotW + 2,
                paddingHorizontal: 4,
                paddingVertical: 2,
                position: 'absolute',
                top: Math.min(plotH - 18, Math.max(0, geo.y(live.price) - 9)),
                width: AXIS_W - 2,
              }}
            >
              <T maxFontSizeMultiplier={1.2} numberOfLines={1} variant="mono" style={{ fontSize: 10 }} tone="#fff">
                {usd(live.price)}
              </T>
            </View>
          ) : null}
          {hiddenBars && !future.length && cutX !== null ? (
            <View style={{ alignItems: 'center', left: cutX, position: 'absolute', top: plotH / 2 - 10, width: plotW - cutX }}>
              <T variant="eyebrow" style={{ fontSize: 10 }} tone={color.inkMuted}>
                Hidden
              </T>
            </View>
          ) : null}
          {/* x labels */}
          {cutX !== null ? (
            // challenge: labels pinned to start, cut-off line and end
            <>
              {xLabelsFor(candles, future, hiddenBars, xLabel).map((l, i) => (
                <T
                  key={`${l}${i}`}
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={1}
                  style={{
                    fontSize: 10,
                    left: i === 0 ? 0 : i === 1 ? cutX - 40 : plotW - 80,
                    position: 'absolute',
                    textAlign: i === 0 ? 'left' : i === 1 ? 'center' : 'right',
                    top: plotH + 4,
                    width: 80,
                  }}
                  variant="mono"
                >
                  {l}
                </T>
              ))}
            </>
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', left: 0, position: 'absolute', top: plotH + 4, width: plotW }}>
              {xLabelsFor(candles, future, hiddenBars, xLabel).map((l, i) => (
                <T key={`${l}${i}`} maxFontSizeMultiplier={1.2} variant="mono" style={{ fontSize: 10 }}>
                  {l}
                </T>
              ))}
            </View>
          )}
          {activeCandle ? <ScrubCard candle={activeCandle} label={xLabel(activeCandle, active ?? 0)} /> : null}
        </>
      ) : null}
    </View>
  )
}

function xLabelsFor(candles: Candle[], future: Candle[], hiddenBars: number, xLabel: XLabel) {
  if (!candles.length) return []
  const first = xLabel(candles[0], 0)
  const mid = xLabel(candles[Math.floor(candles.length / 2)], Math.floor(candles.length / 2))
  const last = xLabel(candles[candles.length - 1], candles.length - 1)
  if (hiddenBars || future.length) {
    const end = future.length ? xLabel(future[future.length - 1], candles.length + future.length - 1) : `+${hiddenBars}h`
    return [first, last, end]
  }
  return [first, mid, last]
}

function LineSeries({
  candles,
  geo,
  plotH,
}: {
  candles: Candle[]
  geo: { x: (i: number) => number; y: (p: number) => number }
  plotH: number
}) {
  const d = candles.map((c, i) => `${i ? 'L' : 'M'}${geo.x(i).toFixed(1)},${geo.y(c.c).toFixed(1)}`).join(' ')
  const area = `${d} L${geo.x(candles.length - 1).toFixed(1)},${plotH} L${geo.x(0).toFixed(1)},${plotH} Z`
  return (
    <G>
      <Path d={area} fill="url(#area)" />
      <Path d={d} fill="none" stroke={color.brand600} strokeLinejoin="round" strokeWidth={1.8} />
    </G>
  )
}

function ScrubCard({ candle, label }: { candle: Candle; label: string }) {
  const change = ((candle.c - candle.o) / candle.o) * 100
  return (
    <View
      pointerEvents="none"
      style={{
        backgroundColor: 'rgba(255,255,255,0.96)',
        borderColor: color.hairlineStrong,
        borderRadius: radius.tile,
        borderWidth: 1,
        gap: 2,
        left: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        position: 'absolute',
        top: 6,
      }}
    >
      <T variant="mono" style={{ fontSize: 10 }}>
        {label}
      </T>
      <T variant="mono" style={{ fontFamily: font.mono, fontSize: 11 }} tone={color.ink}>
        {`O ${usd(candle.o)}  H ${usd(candle.h)}`}
      </T>
      <T variant="mono" style={{ fontSize: 11 }} tone={color.ink}>
        {`L ${usd(candle.l)}  C ${usd(candle.c)}  ${change >= 0 ? '▲' : '▼'}${Math.abs(change).toFixed(2)}%`}
      </T>
    </View>
  )
}
