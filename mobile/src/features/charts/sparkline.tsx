import { useId, useState } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg'

import { color } from '@/theme/tokens'

// Compact card chart: hourly closes as a line with the landing's chartBar area gradient,
// plus the live quote as the last point when available.
export function Sparkline({
  values,
  height = 64,
  live,
  muted,
}: {
  values: number[]
  height?: number
  live?: number | null
  muted?: boolean
}) {
  const [width, setWidth] = useState(0)
  const id = useId().replace(/:/g, '')
  const pts = live ? [...values, live] : values
  let path = ''
  let area = ''
  let last = { x: 0, y: 0 }
  if (width > 0 && pts.length > 1) {
    const hi = Math.max(...pts)
    const lo = Math.min(...pts)
    const span = hi - lo || hi * 0.01
    const pad = 6
    const x = (i: number) => (i / (pts.length - 1)) * (width - pad * 2) + pad
    const y = (v: number) => pad + ((hi - v) / span) * (height - pad * 2)
    path = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
    area = `${path} L${x(pts.length - 1).toFixed(1)},${height} L${x(0).toFixed(1)},${height} Z`
    last = { x: x(pts.length - 1), y: y(pts[pts.length - 1]) }
  }
  const stroke = muted ? color.flat : color.brand600
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, width: '100%' }}
    >
      {path ? (
        <Svg height={height} width={width}>
          <Defs>
            <LinearGradient id={`s${id}`} x1="0" x2="0" y1="0" y2="1">
              <Stop offset="0" stopColor={muted ? '#8A9893' : 'rgb(22,122,95)'} stopOpacity={0.3} />
              <Stop offset="1" stopColor={muted ? '#8A9893' : 'rgb(22,122,95)'} stopOpacity={0.01} />
            </LinearGradient>
          </Defs>
          <Path d={area} fill={`url(#s${id})`} />
          <Path d={path} fill="none" stroke={stroke} strokeDasharray={muted ? '4 4' : undefined} strokeLinejoin="round" strokeWidth={1.8} />
          {live && !muted ? (
            <>
              <Circle cx={last.x} cy={last.y} fill={color.liveRing} r={6} />
              <Circle cx={last.x} cy={last.y} fill={color.live} r={3} />
            </>
          ) : null}
        </Svg>
      ) : null}
    </View>
  )
}
