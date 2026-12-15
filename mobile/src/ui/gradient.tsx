import { useId, useState } from 'react'
import { View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { gradient } from '@/theme/tokens'

// Both gradients are built on react-native-svg (no extra native dependency). Decoration only: they take no touches and
// are hidden from screen readers. `Wash` is the earlier mint wash at the top of a white screen, kept for
// `surface="paper"`.

/**
 * The page of every screen (T-PD-25): one soft vertical gradient from top to bottom, behind the content. It fills its
 * parent and does not scroll. Decoration only.
 */
export function PageWash() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }}
    >
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient id={`p${id}`} x1="0" x2="0" y1="0" y2="1">
            {gradient.page.stops.map((s) => (
              <Stop key={s.offset} offset={s.offset} stopColor={s.color} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect fill={`url(#p${id})`} height="100%" width="100%" />
      </Svg>
    </View>
  )
}

export function Wash({ top = 0, style }: { top?: number; style?: ViewStyle }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [w, setW] = useState(0)
  const { height, stops } = gradient.wash
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      pointerEvents="none"
      style={[{ height, left: 0, position: 'absolute', right: 0, top }, style]}
    >
      {w > 0 ? (
        <Svg height={height} width={w}>
          <Defs>
            <LinearGradient id={`w${id}`} x1="0" x2="0" y1="0" y2="1">
              {stops.map((s) => (
                <Stop key={s.offset} offset={s.offset} stopColor={s.color} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect fill={`url(#w${id})`} height={height} width={w} />
        </Svg>
      ) : null}
    </View>
  )
}
