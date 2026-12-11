import type { ReactElement } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Defs, G, LinearGradient, Line, Path, Stop, SvgXml } from 'react-native-svg'

import { COINS } from '@/ui/icons.generated'
import { IconTile } from '@/ui/primitives'

// Coin marks (cryptocurrency-icons, CC0-1.0). Decorative: the asset name is always shown as text next to it.
export function CoinMark({ asset, size = 32 }: { asset: string; size?: number }) {
  const xml = COINS[asset as keyof typeof COINS]
  if (!xml) return <View style={{ height: size, width: size }} />
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }}>
      <SvgXml height={size} width={size} xml={xml} />
    </View>
  )
}

// Simple marks for the three assets the app covers, drawn here with react-native-svg shapes: no logo files, no network
// images (T-A5-12 item 12). They stand in for the letter tile on cards and headers. Decorative: the asset name is always
// text next to them, so they are hidden from screen readers.
export function AssetMark({ asset, size = 40 }: { asset: string; size?: number }) {
  const mark = MARKS[asset]
  if (!mark) return <IconTile label={asset[0]} size={size} />
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }}>
      <Svg height={size} viewBox="0 0 32 32" width={size}>
        {mark}
      </Svg>
    </View>
  )
}

const WHITE = '#FFFFFF'

const MARKS: Record<string, ReactElement> = {
  // Orange disc, white ₿ drawn as a "B" with two short ticks top and bottom.
  BTC: (
    <G>
      <Circle cx={16} cy={16} fill="#F7931A" r={16} />
      <Path
        d="M12 9 H17.2 a3.3 3.3 0 0 1 0 6.6 H12 Z M12 15.6 H18 a3.7 3.7 0 0 1 0 7.4 H12 Z"
        fill="none"
        stroke={WHITE}
        strokeLinejoin="round"
        strokeWidth={2.2}
      />
      <Line stroke={WHITE} strokeLinecap="round" strokeWidth={2} x1={14.6} x2={14.6} y1={6.4} y2={9} />
      <Line stroke={WHITE} strokeLinecap="round" strokeWidth={2} x1={17.6} x2={17.6} y1={6.4} y2={9} />
      <Line stroke={WHITE} strokeLinecap="round" strokeWidth={2} x1={14.6} x2={14.6} y1={23} y2={25.6} />
      <Line stroke={WHITE} strokeLinecap="round" strokeWidth={2} x1={17.6} x2={17.6} y1={23} y2={25.6} />
    </G>
  ),
  // Dark slate disc, a simple diamond (upper and lower halves, the lower a little softer).
  ETH: (
    <G>
      <Circle cx={16} cy={16} fill="#1F2A37" r={16} />
      <Path d="M16 6 L22 16 L16 20 L10 16 Z" fill={WHITE} />
      <Path d="M16 21.4 L22 17.4 L16 26 L10 17.4 Z" fill={WHITE} opacity={0.65} />
    </G>
  ),
  // Dark disc, three slanted bars in the green-to-purple gradient.
  SOL: (
    <G>
      <Defs>
        <LinearGradient id="solBars" x1="0" x2="1" y1="1" y2="0">
          <Stop offset="0" stopColor="#14F195" />
          <Stop offset="1" stopColor="#9945FF" />
        </LinearGradient>
      </Defs>
      <Circle cx={16} cy={16} fill="#0E1116" r={16} />
      <Path d="M11.5 8.6 H24 L21.5 12.6 H9 Z" fill="url(#solBars)" />
      <Path d="M9 13.9 H21.5 L24 17.9 H11.5 Z" fill="url(#solBars)" />
      <Path d="M11.5 19.2 H24 L21.5 23.2 H9 Z" fill="url(#solBars)" />
    </G>
  ),
}
