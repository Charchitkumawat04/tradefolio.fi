import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'

import { coinMarkXml } from '@/ui/coin-marks'

// Coin marks (cryptocurrency-icons 0.18.1, CC0-1.0, vendored). The only coin component (DESIGN.md §6.2): 20 in a
// row's meta line, 24 to 32 in a header; a coin without a vendored mark gets an empty space of the same size.
// Decorative: the asset name is always shown as text next to them, so they are hidden from screen readers.
export function CoinMark({ asset, size = 32 }: { asset: string; size?: number }) {
  const xml = coinMarkXml(asset)
  if (!xml) return <View style={{ height: size, width: size }} />
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }}>
      <SvgXml height={size} width={size} xml={xml} />
    </View>
  )
}
