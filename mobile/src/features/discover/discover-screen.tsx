import { useState } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'

import { ApiError, type Market } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { ago, utcTime } from '@/features/data/format'
import { useMarkets, useNow } from '@/features/data/hooks'
import { MarketCard } from '@/features/discover/market-card'
import { type AssetId, useLocal } from '@/features/local/local-store'
import { SignalFeed } from '@/features/signals/signal-feed'
import { color, radius } from '@/theme/tokens'
import { Attribution, Button, Chip, LiveDot, Notice, PageHeader, Screen, SectionHead, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function FreshnessPill({ markets }: { markets: Market[] }) {
  const now = useNow()
  if (!markets.length) return null
  const newest = Math.max(...markets.map((m) => m.freshness.last_bar_close_ts))
  const stale = markets.some((m) => m.freshness.stale)
  return (
    <View
      accessibilityLabel={`${stale ? 'Some data is stale.' : 'Data is current.'} Last hourly bar closed at ${utcTime(newest)}, ${ago(now - newest)}.`}
      accessible
      style={{
        alignItems: 'center',
        backgroundColor: stale ? color.amberTint : color.white,
        borderColor: color.hairline,
        borderRadius: radius.pill,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
      }}
    >
      <LiveDot stale={stale} />
      <View>
        <T variant="eyebrow" style={{ fontSize: 9.5, lineHeight: 12 }} tone={stale ? color.amberInk : color.brand}>
          {stale ? 'Stale' : 'Hourly'}
        </T>
        <T variant="micro" style={{ fontSize: 10.5 }} tone={color.ink}>
          {`bar ${utcTime(newest)}`}
        </T>
      </View>
    </View>
  )
}

export function DiscoverScreen() {
  const markets = useMarkets()
  const local = useLocal()
  const qc = useQueryClient()
  const [filter, setFilter] = useState<AssetId | 'ALL'>(local.assets.length === 1 ? local.assets[0] : 'ALL')
  const [refreshing, setRefreshing] = useState(false)

  const list = (markets.data ?? [])
    .filter((m) => (filter === 'ALL' ? local.assets.includes(m.base as AssetId) || local.assets.length === 0 : m.base === filter))
    .sort((a, b) => ['SOL', 'BTC', 'ETH'].indexOf(a.base) - ['SOL', 'BTC', 'ETH'].indexOf(b.base))

  async function refresh() {
    setRefreshing(true)
    await qc.invalidateQueries()
    setRefreshing(false)
  }

  return (
    <Screen
      header={<PageHeader kicker={greeting()} right={markets.data ? <FreshnessPill markets={markets.data} /> : null} title="Discover" />}
      refreshControl={<RefreshControl colors={[color.brand]} onRefresh={() => void refresh()} refreshing={refreshing} />}
    >
      <ScrollView
        accessibilityLabel="Filter markets"
        contentContainerStyle={{ gap: 8, paddingRight: 8 }}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -20, paddingLeft: 20 }}
      >
        <Chip label="All" onPress={() => setFilter('ALL')} selected={filter === 'ALL'} />
        {(['SOL', 'BTC', 'ETH'] as const).map((a) => (
          <Chip
            accessibilityLabel={`${a} only`}
            key={a}
            label={`${a} / USD`}
            onPress={() => setFilter(a)}
            selected={filter === a}
          />
        ))}
        <View style={{ alignItems: 'center', borderColor: color.hairlineStrong, borderRadius: 100, borderWidth: 1, justifyContent: 'center', minHeight: 36, paddingHorizontal: 12 }}>
          <T variant="small" tone={color.ink}>
            1h
          </T>
        </View>
      </ScrollView>

      <SectionHead accent="signals" title="Live" />
      <SignalFeed assets={filter === 'ALL' ? local.assets : [filter]} />

      <SectionHead accent="charts" title="Market" />

      {markets.isLoading ? (
        <>
          <Skeleton height={168} style={{ borderRadius: radius.card }} />
          <Skeleton height={168} style={{ borderRadius: radius.card }} />
        </>
      ) : markets.isError ? (
        <Notice
          action={<Button icon="refresh-cw" label="Retry" onPress={() => void markets.refetch()} variant="light" />}
          body={
            markets.error instanceof ApiError && markets.error.code === 'NETWORK'
              ? 'You may be offline, or the tradefolio.fi server is not running. Nothing shown here is cached as current.'
              : plainApiError(markets.error)
          }
          icon="wifi-off"
          title="Market data unavailable"
          tone="danger"
        />
      ) : (
        list.map((m) => <MarketCard key={m.id} market={m} />)
      )}
      {markets.data && !list.length ? (
        <Notice body="Change the filter or your asset preferences in Profile." icon="funnel" title="No market matches this filter" />
      ) : null}


      <View style={{ gap: 4, marginTop: 4 }}>
        <Attribution />
        <T variant="micro">
          Prices are CoinGecko aggregated indices across venues, not prices you could trade at. Hourly bars are shown only once
          complete. Paper trading by default. Optional spot swap from your own wallet is coming soon.
        </T>
      </View>
    </Screen>
  )
}
