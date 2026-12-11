import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { ApiError, type SetupFeed } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { useSetupFeed, useSignalGroups } from '@/features/data/hooks'
import { feedView } from '@/features/discover/feed-view'
import { FeedStateCard, SetupsList } from '@/features/discover/setup-feed'
import type { AssetId } from '@/features/local/local-store'
import { SignalCard } from '@/features/signals/signal-card'
import { EMPTY_FEED_TEXT } from '@/features/signals/signal-types'
import { color, radius } from '@/theme/tokens'
import { Button, Card, Icon, type IconName, Notice, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

const PAGE = 12

// Discover's live signal feed (ADR 0003): GET /v1/signals grouped one card per condition, plus the honest state of the
// tested-rule feed (GET /v1/setups). Live triggers come first (T-A5-12 item 3); the tested-rule state follows as a
// one-line summary when triggers exist, or as its own card when none do. Nothing here is a placeholder.
export function SignalFeed({ assets }: { assets: AssetId[] }) {
  const signals = useSignalGroups(assets)
  const setups = useSetupFeed()
  const [shown, setShown] = useState(PAGE)
  const list = signals.groups.slice(0, shown)
  const hasTriggers = !signals.isLoading && !signals.isError && list.length > 0

  return (
    <View style={{ gap: 14 }}>
      {signals.isLoading ? (
        <>
          <Skeleton height={220} style={{ borderRadius: radius.card }} />
          <Skeleton height={220} style={{ borderRadius: radius.card }} />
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
      ) : null}

      <SetupsState
        feed={setups.data}
        hasTriggers={hasTriggers}
        isError={setups.isError}
        isLoading={setups.isLoading}
      />

      {!signals.isLoading && !signals.isError && !list.length ? (
        <StateCard body={EMPTY_FEED_TEXT} icon="moon" title="No setups right now" />
      ) : null}

      <Explainer />
    </View>
  )
}

// One sentence and a link, so it never fills the first screen (T-A5-12 item 5).
function Explainer() {
  return (
    <View style={{ gap: 6 }}>
      <T variant="small">
        When one of the eight tested rules fires on SOL, BTC or ETH, it appears here 5–10 minutes after the hourly close,
        with its evidence grade. Every trigger is kept and resolved later from real candles, losses included.
      </T>
      <T
        accessibilityRole="link"
        onPress={() => router.push('/profile/methodology')}
        style={{ alignSelf: 'flex-start', minHeight: 32, paddingVertical: 6, textDecorationLine: 'underline' }}
        tone={color.brand}
        variant="small"
      >
        How we test
      </T>
    </View>
  )
}

// The tested-rule feed's own state, shown as the server states it (reason included). `SETUPS` lists the cards.
function SetupsState({
  feed,
  hasTriggers,
  isLoading,
  isError,
}: {
  feed: SetupFeed | undefined
  hasTriggers: boolean
  isLoading: boolean
  isError: boolean
}) {
  if (isLoading) return hasTriggers ? null : <Skeleton height={96} style={{ borderRadius: radius.card }} />
  if (isError || !feed) {
    return <T variant="micro">The tested-rule summary could not be loaded; signals above are unaffected.</T>
  }
  const view = feedView(feed, hasTriggers)
  switch (view.kind) {
    case 'list':
      return <SetupsList setups={feed.setups} />
    case 'summary':
      return (
        <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: 8 }}>
          <View style={{ paddingTop: 2 }}>
            <Icon name="info" size={14} tone={color.inkMuted} />
          </View>
          <T style={{ flex: 1 }} variant="small">
            {view.text}
          </T>
        </View>
      )
    case 'card': {
      const ungraded = feed.setups.length
      return (
        <FeedStateCard
          detail={ungraded ? `${ungraded} rules tested across SOL, BTC and ETH. None is evidence-qualified.` : undefined}
          reason={feed.reason ?? undefined}
          state={view.state}
        />
      )
    }
    default:
      return null
  }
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
