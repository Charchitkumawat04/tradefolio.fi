import { router } from 'expo-router'
import { View } from 'react-native'

import type { Market } from '@/features/data/api'
import { assetName, bpToPct, usd } from '@/features/data/format'
import { useCandles, useQuote } from '@/features/data/hooks'
import { color, font, space } from '@/theme/tokens'
import { Card, Figure } from '@/ui/card'
import { CoinMark } from '@/ui/coin'
import { Icon, Skeleton } from '@/ui/primitives'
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
 * A market under "Markets" on Discover, as a card (T-PD-23): at the top the coin logo 20 dp, the ticker and the name;
 * lower, the price as the large value; under it the 24-hour change. The whole card opens the coin chart. The price is
 * the live quote, or the last hourly close while the quote is loading or failed. The same facts as the row it replaces.
 */
export function MarketCard({ market }: { market: Market }) {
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
    <Card
      accessibilityHint="Opens the hourly chart"
      accessibilityLabel={label}
      onPress={() => router.push({ params: { id: market.id }, pathname: '/discover/market/[id]' })}
    >
      <Figure
        label={
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
            <CoinMark asset={market.base} size={20} />
            <T style={{ fontFamily: font.sansSemibold }} tone={color.ink} variant="meta">
              {market.base}
            </T>
            <T numberOfLines={1} style={{ flexShrink: 1 }} variant="meta">
              {assetName(market.base)}
            </T>
          </View>
        }
        sub={quote.data ? <ChangeBadge bp={bp} /> : stale ? <T tone={color.warn} variant="meta">Stale</T> : null}
        value={price ? usd(price) : <Skeleton height={24} style={{ width: 96 }} />}
      />
    </Card>
  )
}

/** A market card while the list is loading: the same height, three placeholder lines. */
export function MarketCardSkeleton() {
  return (
    <Card>
      <Figure
        label={<Skeleton height={16} style={{ width: 72 }} />}
        sub={<Skeleton height={14} style={{ width: 64 }} />}
        value={<Skeleton height={24} style={{ width: 96 }} />}
      />
    </Card>
  )
}
