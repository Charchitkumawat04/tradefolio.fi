import { router } from 'expo-router'
import { View } from 'react-native'

import type { Market } from '@/features/data/api'
import { assetName, bpToPct, usd } from '@/features/data/format'
import { useCandles, useQuote } from '@/features/data/hooks'
import { color, space } from '@/theme/tokens'
import { CoinMark } from '@/ui/coin'
import { Icon, Row, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

/**
 * The 24-hour change as plain text: an arrow, the signed figure and "24h", in `up`, `down` or `muted`. Never colour
 * alone: the sign and the arrow carry it too. No pill (SIMPLE_CHANGES.md §6: no pills that are not controls).
 */
export function ChangeBadge({ bp, size = 'small' }: { bp: number | null; size?: 'small' | 'large' }) {
  if (bp === null) return <T variant="meta">24h change unavailable</T>
  const up = bp > 0
  const flat = bp === 0
  const tone = flat ? color.muted : up ? color.up : color.down
  return (
    <View style={{ alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 2 }}>
      <Icon name={flat ? 'minus' : up ? 'arrow-up-right' : 'arrow-down-right'} size={size === 'large' ? 16 : 14} tone={tone} />
      <T style={size === 'large' ? { fontSize: 15, lineHeight: 20 } : null} tone={tone} variant="meta">
        {`${bpToPct(bp)} 24h`}
      </T>
    </View>
  )
}

/**
 * A market under "Markets" on Discover (SIMPLE_CHANGES.md §2.1, MOBILE_IA.md 7.2 D-1): coin logo 32 dp, the name in
 * `bodyStrong` with the ticker under it, the price and the 24-hour change at the right in tabular figures, a chevron.
 * Opens the coin chart. The price is the live quote, or the last hourly close while the quote is loading or failed.
 */
export function MarketRow({ market }: { market: Market }) {
  const candles = useCandles(market.id, 48)
  const quote = useQuote(market.id)
  const last = candles.data?.candles.at(-1)
  const price = quote.data?.price ?? last?.c
  const stale = market.freshness.stale || quote.data?.stale
  const bp = quote.data?.change_24h_bp ?? null

  const label = [
    `${assetName(market.base)}, ${market.base}.`,
    price ? `Price ${usd(price)}${quote.data ? ' (live quote)' : ' (last hourly close)'}.` : '',
    bp != null ? `24 hour change ${bpToPct(bp)}.` : '',
    stale ? 'Data is stale.' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Row
      accessibilityHint="Opens the hourly chart"
      accessibilityLabel={label}
      detail={market.base}
      label={assetName(market.base)}
      lead={<CoinMark asset={market.base} size={32} />}
      onPress={() => router.push({ params: { id: market.id }, pathname: '/discover/market/[id]' })}
      right={
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
          <View style={{ alignItems: 'flex-end' }}>
            {price ? <T variant="bodyStrong">{usd(price)}</T> : <Skeleton height={20} style={{ width: 80 }} />}
            {quote.data ? <ChangeBadge bp={bp} /> : stale ? <T tone={color.warn} variant="meta">Stale</T> : null}
          </View>
          <Icon name="chevron-right" size={20} tone={color.lineStrong} />
        </View>
      }
    />
  )
}
