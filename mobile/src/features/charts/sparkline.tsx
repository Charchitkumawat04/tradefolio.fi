import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'

import { color } from '@/theme/tokens'

// Compact chart: hourly closes as one ink line (no area fill or gradient, DESIGN.md §2.2), plus the live quote as
// the last point when available.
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
  const pts = live ? [...values, live] : values
  let path = ''
  let last = { x: 0, y: 0 }
  if (width > 0 && pts.length > 1) {
    const hi = Math.max(...pts)
    const lo = Math.min(...pts)
    const span = hi - lo || hi * 0.01
    const pad = 6
    const x = (i: number) => (i / (pts.length - 1)) * (width - pad * 2) + pad
    const y = (v: number) => pad + ((hi - v) / span) * (height - pad * 2)
    path = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
    last = { x: x(pts.length - 1), y: y(pts[pts.length - 1]) }
  }
  const stroke = muted ? color.flat : color.ink
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, width: '100%' }}
    >
      {path ? (
        <Svg height={height} width={width}>
          <Path d={path} fill="none" stroke={stroke} strokeDasharray={muted ? '4 4' : undefined} strokeLinejoin="round" strokeWidth={1.8} />
          {live && !muted ? (
            <>
              <Circle cx={last.x} cy={last.y} fill={color.line} r={6} />
              <Circle cx={last.x} cy={last.y} fill={color.ink} r={3} />
            </>
          ) : null}
        </Svg>
      ) : null}
    </View>
  )
}
