import { useId, useState } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'

import { gradient, type GradientName } from '@/theme/tokens'

function vector(angle: number) {
  // CSS angle: 0deg points up, 180deg points down. Convert to SVG objectBoundingBox coordinates.
  const rad = ((angle - 90) * Math.PI) / 180
  const x = Math.cos(rad) / 2
  const y = Math.sin(rad) / 2
  return { x1: 0.5 - x, x2: 0.5 + x, y1: 0.5 - y, y2: 0.5 + y }
}

// Absolute-fill gradient background built on react-native-svg (no extra native dependency).
export function Gradient({
  name,
  radius = 0,
  glow,
  style,
}: {
  name: GradientName
  radius?: number
  glow?: boolean
  style?: ViewStyle
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [size, setSize] = useState({ h: 0, w: 0 })
  const g = gradient[name]
  const v = vector(g.angle)
  // CSS clamps border-radius to half the box; SVG does not, so clamp here to keep pills round.
  const r = Math.min(radius, size.h / 2, size.w / 2)
  return (
    <View
      onLayout={(e) => setSize({ h: e.nativeEvent.layout.height, w: e.nativeEvent.layout.width })}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }, style]}
    >
      {size.w > 0 ? (
        <Svg height={size.h} width={size.w}>
          <Defs>
            <LinearGradient id={`g${id}`} x1={v.x1} x2={v.x2} y1={v.y1} y2={v.y2}>
              {g.stops.map(([c, o]) => (
                <Stop key={`${c}${o}`} offset={o} stopColor={c} />
              ))}
            </LinearGradient>
            {glow ? (
              // landing heroGlow: radial 55% 45% at 50% 40%, rgba(160,230,200,.35)
              <RadialGradient cx="0.5" cy="0.3" id={`r${id}`} rx="0.6" ry="0.5">
                <Stop offset="0" stopColor="rgb(160,230,200)" stopOpacity={0.35} />
                <Stop offset="1" stopColor="rgb(160,230,200)" stopOpacity={0} />
              </RadialGradient>
            ) : null}
          </Defs>
          <Rect fill={`url(#g${id})`} height={size.h} rx={r} ry={r} width={size.w} />
          {glow ? <Rect fill={`url(#r${id})`} height={size.h} width={size.w} /> : null}
        </Svg>
      ) : null}
    </View>
  )
}
