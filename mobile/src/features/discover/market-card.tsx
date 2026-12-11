import { router } from 'expo-router'
import { View } from 'react-native'

import { Sparkline } from '@/features/charts/sparkline'
import { chartSummary } from '@/features/charts/summary'
import type { Market } from '@/features/data/api'
import { assetName, bpToPct, usd, utcTime } from '@/features/data/format'
import { useCandles, useQuote } from '@/features/data/hooks'
import { color } from '@/theme/tokens'
import { AssetMark } from '@/ui/coin'
import { Icon, PressableCard, Skeleton, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

export function ChangeBadge({ bp, size = 'small' }: { bp: number | null; size?: 'small' | 'large' }) {
  if (bp === null) return <T variant="small">24h change unavailable</T>
  const up = bp > 0
  const flat = bp === 0
  const tone = flat ? color.inkMuted : up ? color.brand : color.coralInk
  return (
    <View
      style={{
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: flat ? color.grey50 : up ? color.mint100 : color.coralTint,
        borderRadius: 100,
        flexDirection: 'row',
        gap: 4,
        paddingHorizontal: size === 'large' ? 10 : 8,
        paddingVertical: size === 'large' ? 4 : 2,
      }}
    >
      <Icon
        name={flat ? 'minus' : up ? 'arrow-up-right' : 'arrow-down-right'}
        size={size === 'large' ? 15 : 13}
        tone={tone}
      />
      <T variant="small" style={size === 'large' ? { fontSize: 14 } : null} tone={tone}>
        {`${bpToPct(bp)} 24h`}
      </T>
    </View>
  )
}

export function MarketCard({ market }: { market: Market }) {
  const candles = useCandles(market.id, 48)
  const quote = useQuote(market.id)
  const pair = `${market.base} / ${market.quote}`
  const closes = candles.data?.candles.map((c) => c.c) ?? []
  const last = candles.data?.candles.at(-1)
  const price = quote.data?.price ?? last?.c
  const stale = market.freshness.stale || quote.data?.stale

  const label = [
    `${assetName(market.base)}, ${pair}, hourly.`,
    price ? `Price ${usd(price)}${quote.data ? ' (live quote)' : ' (last hourly close)'}.` : '',
    quote.data?.change_24h_bp != null ? `24 hour change ${bpToPct(quote.data.change_24h_bp)}.` : '',
    candles.data ? chartSummary(pair, candles.data.candles) : '',
    stale ? 'Data is stale.' : '',
  ].join(' ')

  return (
    <PressableCard
      accessibilityHint="Opens the full hourly chart"
      accessibilityLabel={label}
      onPress={() => router.push({ params: { id: market.id }, pathname: '/discover/market/[id]' })}
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <AssetMark asset={market.base} />
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="small">{`${pair} · 1h`}</T>
          <T variant="cardTitle">{assetName(market.base)}</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {price ? <T variant="priceSmall">{usd(price)}</T> : <Skeleton height={24} style={{ width: 90 }} />}
          {quote.data ? <ChangeBadge bp={quote.data.change_24h_bp} /> : null}
        </View>
      </View>
      {candles.isLoading ? (
        <Skeleton height={64} />
      ) : (
        <Sparkline live={quote.data?.price} muted={!!stale} values={closes} />
      )}
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          justifyContent: 'space-between',
        }}
      >
        <T variant="micro">
          {last ? `48h · last bar closed ${utcTime(last.close_ts)}` : candles.isError ? 'Candles unavailable' : ' '}
        </T>
        {stale ? <Tag label="Stale" tone="amber" /> : <Tag label="Aggregated index" tone="grey" />}
      </View>
    </PressableCard>
  )
}
