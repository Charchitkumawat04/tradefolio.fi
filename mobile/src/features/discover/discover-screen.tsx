import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'

import { ApiError, type Market } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { ago, utcTime } from '@/features/data/format'
import { useMarkets, useNow } from '@/features/data/hooks'
import { freshnessText } from '@/features/discover/feed-view'
import { MarketCard, MarketCardSkeleton } from '@/features/discover/market-card'
import { type AssetId, useLocal } from '@/features/local/local-store'
import { SignalFeed } from '@/features/signals/signal-feed'
import { SIGNAL_NOTICE } from '@/features/signals/signal-types'
import { color, font, space } from '@/theme/tokens'
import { Card, CARD_GAP, CardGrid, SectionIntro } from '@/ui/card'
import { AppBar, Attribution, Button, Chip, Freshness, Notice, Screen } from '@/ui/primitives'
import { MIN_TOUCH } from '@/ui/shared-sizes'
import { T } from '@/ui/text'

/** T-PD-23: one line under each section heading. The Markets line is the sentence that stood at the foot of Discover. */
export const SIGNALS_LINE = 'Rule triggers on hourly candles.'
export const MARKETS_LINE = 'Prices are a CoinGecko index, not a price you can trade at.'

/** The freshness line under the title: plain `meta`, "Hourly close 06:00 UTC"; warns when stale. */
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

// Discover as cards (T-PD-23, the founder's reference pattern): a light neutral page, the title with the profile button
// at the top right and the freshness line under it, the filter chips, then two sections, each a heading, one line and
// its cards: "Signals" (one full-width card per signal) and "Markets" (the coins two to a row, price as the large
// value). The full notice, "How we test" and the attribution close the page in one full-width card. Every fact, number,
// notice and action of the earlier Discover (SIMPLE_CHANGES.md §2.1) is still here; nothing was added.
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
      // T-PD-25: the title row floats and turns to glass over scrolled content. The freshness line is `muted`, so it
      // stays on the page, as the first line of the content.
      floating={<AppBar title="Discover" />}
      header={markets.data ? <FreshnessLine markets={markets.data} /> : null}
      refreshControl={
        <RefreshControl colors={[color.brand]} onRefresh={() => void refresh()} refreshing={refreshing} />
      }
      surface="sunk"
    >
      <ScrollView
        accessibilityLabel="Filter markets"
        contentContainerStyle={{ gap: space[2], paddingRight: space[2] }}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -space.gutter, marginTop: -space[3], paddingLeft: space.gutter }}
      >
        <Chip label="All" onPress={() => setFilter('ALL')} onSunk selected={filter === 'ALL'} />
        {(['SOL', 'BTC', 'ETH'] as const).map((a) => (
          <Chip
            accessibilityLabel={`${a} only`}
            key={a}
            label={a}
            onPress={() => setFilter(a)}
            onSunk
            selected={filter === a}
          />
        ))}
      </ScrollView>

      <View style={{ gap: CARD_GAP }}>
        <SectionIntro text={SIGNALS_LINE} title="Signals" />
        <SignalFeed assets={filter === 'ALL' ? local.assets : [filter]} />
      </View>

      <View style={{ gap: CARD_GAP }}>
        <SectionIntro text={MARKETS_LINE} title="Markets" />
        {markets.isLoading ? (
          <CardGrid>
            <MarketCardSkeleton />
            <MarketCardSkeleton />
            <MarketCardSkeleton />
          </CardGrid>
        ) : markets.isError ? (
          <Notice
            action={<Button icon="refresh-cw" label="Retry" onPress={() => void markets.refetch()} variant="secondary" />}
            body={
              markets.error instanceof ApiError && markets.error.code === 'NETWORK'
                ? 'You may be offline, or the tradefolio.fi server is not running. Nothing shown here is cached as current.'
                : plainApiError(markets.error)
            }
            card
            icon="wifi-off"
            title="Market data unavailable"
            tone="danger"
          />
        ) : (
          <CardGrid>
            {list.map((m) => (
              <MarketCard key={m.id} market={m} />
            ))}
          </CardGrid>
        )}
        {markets.data && !list.length ? (
          <Card>
            <Notice
              body="Change the filter or your asset preferences in Profile."
              icon="funnel"
              title="No market matches this filter"
            />
          </Card>
        ) : null}
      </View>

      {/* The long notice takes a full-width card. The sentence about index prices is now the line under "Markets". */}
      <Card gap={space[1]}>
        <T variant="notice">{SIGNAL_NOTICE}</T>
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
      </Card>
    </Screen>
  )
}
