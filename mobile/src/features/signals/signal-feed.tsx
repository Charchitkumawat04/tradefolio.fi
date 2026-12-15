import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { ApiError, type SetupFeed } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { useSetupFeed, useSignalGroups } from '@/features/data/hooks'
import { feedSections, feedView } from '@/features/discover/feed-view'
import { FeedStateCard, SetupsList } from '@/features/discover/setup-feed'
import type { AssetId } from '@/features/local/local-store'
import { SignalRow } from '@/features/signals/signal-card'
import { EMPTY_FEED_TEXT } from '@/features/signals/signal-types'
import { color, space } from '@/theme/tokens'
import { Card, CARD_GAP } from '@/ui/card'
import { Button, Icon, Notice, Skeleton, type IconName } from '@/ui/primitives'
import { T } from '@/ui/text'

const PAGE = 12

// Discover's live signal feed (ADR 0003): GET /v1/signals grouped one row per condition, plus the honest state of the
// tested-rule feed (GET /v1/setups). The order comes from feedSections (tested): warnings (stale data, a failed setups
// load) first, then the signal rows, then the tested list or state card, then the one-line tested-rule summary and the
// timing line at the end of the feed (SIMPLIFY.md, note 4). Nothing here is a placeholder. T-PD-23: every block is a
// full-width card (a signal, a state, a skeleton) or a banner with the cards' radius; the two closing lines stay text.
export function SignalFeed({ assets }: { assets: AssetId[] }) {
  const signals = useSignalGroups(assets)
  const setups = useSetupFeed()
  const [shown, setShown] = useState(PAGE)
  const list = signals.groups.slice(0, shown)
  const signalsState = signals.isLoading ? 'loading' : signals.isError ? 'error' : list.length ? 'triggers' : 'empty'
  const feed = setups.data
  const setupsError = !setups.isLoading && (setups.isError || !feed)
  const sections = feedSections({ feed, setupsError, setupsLoading: setups.isLoading, signals: signalsState })

  return (
    <View style={{ gap: CARD_GAP }}>
      {sections.map((section) => {
        switch (section) {
          case 'stale':
            return feed && feed.state === 'DATA_STALE' ? (
              <FeedStateCard key={section} reason={feed.reason ?? undefined} state="DATA_STALE" />
            ) : null
          case 'setups_error':
            return (
              <Notice
                action={
                  <Button icon="refresh-cw" label="Retry" onPress={() => void setups.refetch()} variant="secondary" />
                }
                body="The tested-rule summary could not be loaded, so the cards below are shown without it. Their evidence grades are unaffected."
                card
                icon="circle-alert"
                key={section}
                title="Tested-rule summary unavailable"
                tone="warning"
              />
            )
          case 'signals_loading':
            return (
              <View key={section} style={{ gap: CARD_GAP }}>
                <RowSkeleton />
                <RowSkeleton />
                <RowSkeleton />
              </View>
            )
          case 'signals_error':
            return (
              <Notice
                action={
                  <Button icon="refresh-cw" label="Retry" onPress={() => void signals.refetch()} variant="secondary" />
                }
                body={
                  signals.error instanceof ApiError && signals.error.code === 'NETWORK'
                    ? 'You may be offline, or the tradefolio.fi server is not running. Nothing shown here is cached as current.'
                    : plainApiError(signals.error)
                }
                card
                icon="wifi-off"
                key={section}
                title="Signals unavailable"
                tone="danger"
              />
            )
          case 'triggers':
            return (
              <View key={section} style={{ gap: space[4] }}>
                <View style={{ gap: CARD_GAP }}>
                  {list.map((g) => (
                    <SignalRow group={g} key={g.key} />
                  ))}
                </View>
                {signals.groups.length > shown ? (
                  <Button label="Show earlier signals" onPress={() => setShown((n) => n + PAGE)} variant="secondary" />
                ) : null}
              </View>
            )
          case 'setups_loading':
            return (
              <Card key={section}>
                <Skeleton height={48} />
              </Card>
            )
          case 'summary':
          case 'list':
          case 'card':
            return feed ? <SetupsState feed={feed} hasTriggers={signalsState === 'triggers'} key={section} /> : null
          case 'empty':
            // One "Practise on history" button at most: the state card above already has one.
            return (
              <StateCard
                body={EMPTY_FEED_TEXT}
                icon="moon"
                key={section}
                title="No setups right now"
                withAction={!sections.includes('card')}
              />
            )
          case 'explainer':
            return <Explainer key={section} />
        }
      })}
    </View>
  )
}

// The timing line, at the end of the feed until A0 decides (SIMPLIFY.md, note 4). "How we test" and the full notice
// are at the foot of Discover.
function Explainer() {
  return <T variant="meta">Triggers appear 5–10 min after the hourly close and are scored later from real candles.</T>
}

/** A placeholder in the shape of a signal card: four lines in `paperSunk` on a white card. */
function RowSkeleton() {
  return (
    <Card>
      <View accessibilityLabel="Loading" style={{ gap: space[2] }}>
        <Skeleton height={16} style={{ width: 140 }} />
        <Skeleton height={20} style={{ marginTop: space[2], width: '80%' }} />
        <Skeleton height={18} style={{ width: '65%' }} />
        <Skeleton height={14} style={{ width: '55%' }} />
      </View>
    </Card>
  )
}

// The tested-rule feed's own state, shown as the server states it (reason included). `SETUPS` lists the cards.
function SetupsState({ feed, hasTriggers }: { feed: SetupFeed; hasTriggers: boolean }) {
  const view = feedView(feed, hasTriggers)
  switch (view.kind) {
    case 'list':
      return <SetupsList setups={feed.setups} />
    case 'summary':
      return (
        // At the end of the feed until A0 decides (SIMPLIFY.md, note 4).
        <T variant="meta">{view.text}</T>
      )
    case 'card': {
      // Only what the server returned: the list is not a complete test ledger.
      const listed = feed.setups.length
      const qualified = feed.setups.filter((s) => s.evidence_grade === 'EVIDENCE_QUALIFIED').length
      return (
        <FeedStateCard
          detail={
            listed
              ? `${qualified} of ${listed} listed rule–coin pairs ${qualified === 1 ? 'is' : 'are'} evidence-qualified.`
              : undefined
          }
          reason={feed.reason ?? undefined}
          state={view.state}
        />
      )
    }
    default:
      return null
  }
}

// The empty feed (DESIGN.md §9, wording unchanged): no icon tile; a full-width card (T-PD-23).
function StateCard({ icon, title, body, withAction }: { icon: IconName; title: string; body: string; withAction: boolean }) {
  return (
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
        <Icon name={icon} size={20} tone={color.ink} />
        <T style={{ flex: 1 }} variant="bodyStrong">
          {title}
        </T>
      </View>
      <T tone={color.muted} variant="body">
        {body}
      </T>
      {withAction ? (
        <View style={{ alignItems: 'flex-start', marginTop: space[2] }}>
          <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="secondary" />
        </View>
      ) : null}
    </Card>
  )
}
