import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'

import { COINS } from '@/ui/icons.generated'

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
