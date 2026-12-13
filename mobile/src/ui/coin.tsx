import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'

import { coinMarkXml } from '@/ui/coin-marks'
import { IconTile } from '@/ui/primitives'

// Coin marks (cryptocurrency-icons 0.18.1, CC0-1.0, vendored). Decorative: the asset name is always shown as text next
// to them, so they are hidden from screen readers.
export function CoinMark({ asset, size = 32 }: { asset: string; size?: number }) {
  const xml = coinMarkXml(asset)
  if (!xml) return <View style={{ height: size, width: size }} />
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }}>
      <SvgXml height={size} width={size} xml={xml} />
    </View>
  )
}

// The mark on Discover cards, market and signal headers (T-DT-05 A-12: these were hand-drawn shapes). The same vendored
// files as CoinMark; an asset without one gets its letter on a tile.
export function AssetMark({ asset, size = 40 }: { asset: string; size?: number }) {
  if (!coinMarkXml(asset)) return <IconTile label={asset[0]} size={size} />
  return <CoinMark asset={asset} size={size} />
}
