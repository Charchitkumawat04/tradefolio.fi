import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { ApiError, type SetupFeed } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { useSetupFeed, useSignalGroups } from '@/features/data/hooks'
import { FeedStateCard, SetupsList } from '@/features/discover/setup-feed'
import type { AssetId } from '@/features/local/local-store'
import { SignalCard } from '@/features/signals/signal-card'
import { EMPTY_FEED_TEXT } from '@/features/signals/signal-types'
import { color, radius } from '@/theme/tokens'
import { Button, Card, Eyebrow, Icon, type IconName, Notice, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

const PAGE = 12

// Discover's live signal feed (ADR 0003): GET /v1/signals grouped one card per condition, plus the honest state of the
// tested-rule feed (GET /v1/setups). Nothing here is a placeholder; an empty feed says so.
export function SignalFeed({ assets }: { assets: AssetId[] }) {
  const signals = useSignalGroups(assets)
  const setups = useSetupFeed()
  const [shown, setShown] = useState(PAGE)
  const list = signals.groups.slice(0, shown)

  return (
    <View style={{ gap: 14 }}>
      <Card tone="tint" style={{ gap: 10 }}>
        <Eyebrow label="Live signals" />
        <T variant="body">
          When one of the eight tested rules fires on SOL, BTC or ETH, it appears here 5–10 minutes after the hourly
          close, with its evidence grade. Every trigger is kept and resolved later from real candles, losses included.
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Button label="How we test" onPress={() => router.push('/profile/methodology')} variant="light" />
        </View>
      </Card>

      <SetupsState feed={setups.data} isError={setups.isError} isLoading={setups.isLoading} />

      {signals.isLoading ? (
        <>
          <Skeleton height={260} style={{ borderRadius: radius.card }} />
          <Skeleton height={260} style={{ borderRadius: radius.card }} />
        </>
      ) : signals.isError ? (
        <Notice
          action={<Button icon="refresh-cw" label="Retry" onPress={() => void signals.refetch()} variant="light" />}
          body={
            signals.error instanceof ApiError && signals.error.code === 'NETWORK'
              ? 'You may be offline, or the tradefolio.fi server is not running. Nothing shown here is cached as current.'
              : plainApiError(signals.error)
          }
          icon="wifi-off"
          title="Signals unavailable"
          tone="danger"
        />
      ) : list.length ? (
        <>
          {list.map((g) => (
            <SignalCard group={g} key={g.key} setups={setups.data?.setups} />
          ))}
          {signals.groups.length > shown ? (
            <Button label="Show earlier signals" onPress={() => setShown((n) => n + PAGE)} variant="light" />
          ) : null}
        </>
      ) : (
        <StateCard body={EMPTY_FEED_TEXT} icon="moon" title="No setups right now" />
      )}
    </View>
  )
}

// The tested-rule feed's own state, shown as the server states it (reason included). `SETUPS` lists the cards.
function SetupsState({
  feed,
  isLoading,
  isError,
}: {
  feed: SetupFeed | undefined
  isLoading: boolean
  isError: boolean
}) {
  if (isLoading) return <Skeleton height={96} style={{ borderRadius: radius.card }} />
  if (isError || !feed) {
    return <T variant="micro">The tested-rule summary could not be loaded; signals below are unaffected.</T>
  }
  if (feed.state === 'SETUPS') return <SetupsList setups={feed.setups} />
  const ungraded = feed.setups.length
  return (
    <FeedStateCard
      detail={ungraded ? `${ungraded} rules tested across SOL, BTC and ETH. None is evidence-qualified.` : undefined}
      reason={feed.reason ?? undefined}
      state={feed.state}
    />
  )
}

function StateCard({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: color.mint100,
            borderRadius: radius.tile,
            height: 40,
            justifyContent: 'center',
            width: 40,
          }}
        >
          <Icon name={icon} size={19} tone={color.brand} />
        </View>
        <T style={{ flex: 1 }} variant="cardTitle">
          {title}
        </T>
      </View>
      <T variant="body">{body}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="light" />
      </View>
    </Card>
  )
}
