import { useId, useState } from 'react'
import { View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { gradient } from '@/theme/tokens'

/**
 * The mint wash at the top of a screen (SIMPLE_CHANGES.md §1.2), the one gradient in the app. Brought back from main's
 * `ui/gradient.tsx`, cut down to this gradient. Built on react-native-svg (no extra native dependency). Decoration only:
 * it takes no touches and is hidden from screen readers.
 */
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
