import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'

import { ApiError, type Market } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { ago, utcTime } from '@/features/data/format'
import { useMarkets, useNow } from '@/features/data/hooks'
import { freshnessText } from '@/features/discover/feed-view'
import { MarketRow } from '@/features/discover/market-card'
import { type AssetId, useLocal } from '@/features/local/local-store'
import { SignalFeed } from '@/features/signals/signal-feed'
import { SIGNAL_NOTICE } from '@/features/signals/signal-types'
import { color, font, space } from '@/theme/tokens'
import { AppBar, Attribution, Button, Chip, Freshness, Notice, Screen, SectionHead, Skeleton } from '@/ui/primitives'
import { MIN_TOUCH } from '@/ui/shared-sizes'
import { T } from '@/ui/text'

/** The freshness line at the right of the bar: plain `meta`, "Hourly close 06:00 UTC"; warns when stale. */
export function FreshnessLine({ markets }: { markets: Market[] }) {
  const now = useNow()
  if (!markets.length) return null
  const newest = Math.max(...markets.map((m) => m.freshness.last_bar_close_ts))
  const stale = markets.some((m) => m.freshness.stale)
  return (
    <View
      accessibilityLabel={`${stale ? 'Some data is stale.' : 'Data is current.'} Last hourly bar closed at ${utcTime(newest)}, ${ago(now - newest)}.`}
      accessible
    >
      <Freshness stale={stale} text={freshnessText(stale, utcTime(newest))} />
    </View>
  )
}

// Discover (SIMPLE_CHANGES.md §2.1): the bar with the freshness line, the filter chips, the signal rows, "Markets", the
// full notice once, and the line about prices with "How we test".
export function DiscoverScreen() {
  const markets = useMarkets()
  const local = useLocal()
  const qc = useQueryClient()
  const [filter, setFilter] = useState<AssetId | 'ALL'>(local.assets.length === 1 ? local.assets[0] : 'ALL')
  const [refreshing, setRefreshing] = useState(false)

  const list = (markets.data ?? [])
    .filter((m) =>
      filter === 'ALL' ? local.assets.includes(m.base as AssetId) || local.assets.length === 0 : m.base === filter,
    )
    .sort((a, b) => ['SOL', 'BTC', 'ETH'].indexOf(a.base) - ['SOL', 'BTC', 'ETH'].indexOf(b.base))

  async function refresh() {
    setRefreshing(true)
    await qc.invalidateQueries()
    setRefreshing(false)
  }

  return (
    <Screen
      header={<AppBar right={markets.data ? <FreshnessLine markets={markets.data} /> : null} title="Discover" />}
      refreshControl={
        <RefreshControl colors={[color.brand]} onRefresh={() => void refresh()} refreshing={refreshing} />
      }
    >
      <ScrollView
        accessibilityLabel="Filter markets"
        contentContainerStyle={{ gap: space[2], paddingRight: space[2] }}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -space.gutter, marginTop: -space[3], paddingLeft: space.gutter }}
      >
        <Chip label="All" onPress={() => setFilter('ALL')} selected={filter === 'ALL'} />
        {(['SOL', 'BTC', 'ETH'] as const).map((a) => (
          <Chip accessibilityLabel={`${a} only`} key={a} label={a} onPress={() => setFilter(a)} selected={filter === a} />
        ))}
      </ScrollView>

      <SignalFeed assets={filter === 'ALL' ? local.assets : [filter]} />

      <View style={{ gap: space[1] }}>
        <SectionHead title="Markets" />
        {markets.isLoading ? (
          <View style={{ gap: space[2] }}>
            <Skeleton height={56} />
            <Skeleton height={56} />
            <Skeleton height={56} />
          </View>
        ) : markets.isError ? (
          <Notice
            action={<Button icon="refresh-cw" label="Retry" onPress={() => void markets.refetch()} variant="secondary" />}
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
          <View>
            {list.map((m) => (
              <View key={m.id} style={{ borderBottomColor: color.line, borderBottomWidth: 1 }}>
                <MarketRow market={m} />
              </View>
            ))}
          </View>
        )}
        {markets.data && !list.length ? (
          <Notice
            body="Change the filter or your asset preferences in Profile."
            icon="funnel"
            title="No market matches this filter"
          />
        ) : null}
      </View>

      <View style={{ gap: space[3], marginTop: space[1] }}>
        <T variant="notice">{SIGNAL_NOTICE}</T>
        <View>
          <T variant="meta">Prices are a CoinGecko index, not a price you can trade at.</T>
          {/* Its own 48 dp target, so it is not a one-line link inside the sentence (T-DT-07 criterion 5). */}
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/profile/methodology')}
            style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: MIN_TOUCH }}
          >
            <T style={{ fontFamily: font.sansSemibold }} tone={color.brand} variant="meta">
              How we test
            </T>
          </Pressable>
          <Attribution />
        </View>
      </View>
    </Screen>
  )
}
