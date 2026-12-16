import { useMemo, useState } from 'react'
import { type GestureResponderEvent, View } from 'react-native'
import Svg, { Circle, Defs, G, Line, Path, Pattern, Rect } from 'react-native-svg'

import type { Candle } from '@/features/data/api'
import { usd, utcShort } from '@/features/data/format'
import { color, font, radius } from '@/theme/tokens'
import { T } from '@/ui/text'

const AXIS_W = 58
const AXIS_H = 20

type XLabel = (c: Candle, index: number) => string

/** T-PD-42: a horizontal price line with a small label at the right edge ("Entry $44,954"). */
export interface ChartLevelLine {
  price: number
  label: string
  tone: 'neutral' | 'up' | 'down' | 'muted'
  dashed?: boolean
}
/** T-PD-42: a dot on one candle at a price, with a short label ("Entry", "Exit"). */
export interface ChartMarkerDot {
  index: number
  price: number
  label: string
}

const TONE = { down: color.down, muted: color.muted, neutral: color.ink, up: color.up } as const
const NO_LEVELS: ChartLevelLine[] = []
const NO_MARKERS: ChartMarkerDot[] = []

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
  /** T-PD-42: optional price lines (entry, stop, target...). Callers without them are unchanged. */
  levels?: ChartLevelLine[]
  /** T-PD-42: optional dots on candles (entry, exit). */
  markers?: ChartMarkerDot[]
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
  levels = NO_LEVELS,
  markers = NO_MARKERS,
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
    for (const l of levels) {
      hi = Math.max(hi, l.price)
      lo = Math.min(lo, l.price)
    }
    const pad = (hi - lo) * 0.08 || hi * 0.01
    hi += pad
    lo -= pad
    const slot = plotW / slots
    const y = (p: number) => ((hi - p) / (hi - lo)) * plotH
    const x = (i: number) => i * slot + slot / 2
    const ticks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * (k + 0.5)) / 4)
    return { hi, lo, slot, ticks, x, y }
  }, [all, live, levels, plotH, plotW, slots])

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
                <Pattern height={8} id="hatch" patternTransform="rotate(45)" patternUnits="userSpaceOnUse" width={8}>
                  <Line stroke={color.paperSunk} strokeWidth={3} x1={0} x2={0} y1={0} y2={8} />
                </Pattern>
              </Defs>
              {geo.ticks.map((t) => (
                <Line
                  key={t}
                  stroke={color.line}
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
                <Rect fill={color.paperSunk} height={plotH} opacity={0.6} width={plotW - cutX} x={cutX} y={0} />
              ) : null}
              {asLine ? (
                <LineSeries candles={all} geo={geo} plotH={plotH} />
              ) : (
                <G>
                  {all.map((c, i) => {
                    const up = c.c >= c.o
                    const fill = up ? color.chartUp : color.chartDown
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
                  stroke={live.stale ? color.warn : color.ink}
                  strokeDasharray="5 4"
                  strokeWidth={1.2}
                  x1={0}
                  x2={plotW}
                  y1={geo.y(live.price)}
                  y2={geo.y(live.price)}
                />
              ) : null}
              {levels.map((l) => (
                <Line
                  key={`lv${l.label}`}
                  stroke={TONE[l.tone]}
                  strokeDasharray={l.dashed ? '5 4' : undefined}
                  strokeWidth={1.3}
                  x1={0}
                  x2={plotW}
                  y1={geo.y(l.price)}
                  y2={geo.y(l.price)}
                />
              ))}
              {markers.map((m) =>
                m.index >= 0 && m.index < all.length ? (
                  <Circle
                    cx={geo.x(m.index)}
                    cy={geo.y(m.price)}
                    fill={color.ink}
                    key={`mk${m.label}${m.index}`}
                    r={4.5}
                    stroke={color.paper}
                    strokeWidth={1.5}
                  />
                ) : null,
              )}
              {active !== null ? (
                <Line stroke={color.ink} strokeOpacity={0.4} strokeWidth={1} x1={geo.x(active)} x2={geo.x(active)} y1={0} y2={plotH} />
              ) : null}
            </Svg>
          </View>
          {/* T-PD-42: the level labels at the right edge of the plot, and the marker labels under their dots. */}
          {levels.map((l) => (
            <View
              key={`lt${l.label}`}
              pointerEvents="none"
              style={{
                alignItems: 'flex-end',
                left: 0,
                position: 'absolute',
                top: Math.min(plotH - 16, Math.max(0, geo.y(l.price) - 16)),
                width: plotW - 4,
              }}
            >
              <T
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                style={{ backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 4, fontSize: 10, paddingHorizontal: 3 }}
                tone={TONE[l.tone]}
                variant="mono"
              >
                {l.label}
              </T>
            </View>
          ))}
          {markers.map((m) =>
            m.index >= 0 && m.index < all.length ? (
              <T
                key={`ml${m.label}${m.index}`}
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                style={{
                  fontSize: 10,
                  left: Math.min(plotW - 44, Math.max(0, geo.x(m.index) - 22)),
                  position: 'absolute',
                  textAlign: 'center',
                  top: Math.min(plotH - 14, geo.y(m.price) + 6),
                  width: 44,
                }}
                tone={color.ink}
                variant="mono"
              >
                {m.label}
              </T>
            ) : null,
          )}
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
                backgroundColor: live.stale ? color.warn : color.ink,
                borderRadius: radius.sm,
                left: plotW + 2,
                paddingHorizontal: 4,
                paddingVertical: 2,
                position: 'absolute',
                top: Math.min(plotH - 18, Math.max(0, geo.y(live.price) - 9)),
                width: AXIS_W - 2,
              }}
            >
              <T maxFontSizeMultiplier={1.2} numberOfLines={1} variant="mono" style={{ fontSize: 10 }} tone={color.paper}>
                {usd(live.price)}
              </T>
            </View>
          ) : null}
          {hiddenBars && !future.length && cutX !== null ? (
            <View style={{ alignItems: 'center', left: cutX, position: 'absolute', top: plotH / 2 - 10, width: plotW - cutX }}>
              <T variant="meta" style={{ fontSize: 10 }} tone={color.muted}>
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
  return (
    <G>
      <Path d={d} fill="none" stroke={color.ink} strokeLinejoin="round" strokeWidth={1.8} />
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
        borderColor: color.lineStrong,
        borderRadius: radius.sm,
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
