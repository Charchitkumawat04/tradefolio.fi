import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { ApiError, type SetupFeed } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { useSetupFeed, useSignalGroups } from '@/features/data/hooks'
import { feedSections, feedView } from '@/features/discover/feed-view'
import { FeedStateCard, SetupsList } from '@/features/discover/setup-feed'
import type { AssetId } from '@/features/local/local-store'
import { SignalCard } from '@/features/signals/signal-card'
import { EMPTY_FEED_TEXT, SIGNAL_NOTICE } from '@/features/signals/signal-types'
import { color, radius } from '@/theme/tokens'
import { Button, Icon, Notice, Section, Skeleton, type IconName } from '@/ui/primitives'
import { T } from '@/ui/text'

const PAGE = 12

// Discover's live signal feed (ADR 0003): GET /v1/signals grouped one card per condition, plus the honest state of the
// tested-rule feed (GET /v1/setups). The order comes from feedSections (tested): warnings (stale data, a failed setups
// load) first, then the one-line tested-rule summary, then the triggers, then the tested list or state card. Nothing
// here is a placeholder.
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
    <View style={{ gap: 14 }}>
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
                icon="circle-alert"
                key={section}
                title="Tested-rule summary unavailable"
                tone="warning"
              />
            )
          case 'signals_loading':
            return (
              <View key={section} style={{ gap: 14 }}>
                <Skeleton height={220} style={{ borderRadius: radius.lg }} />
                <Skeleton height={220} style={{ borderRadius: radius.lg }} />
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
                icon="wifi-off"
                key={section}
                title="Signals unavailable"
                tone="danger"
              />
            )
          case 'triggers':
            return (
              <View key={section} style={{ gap: 14 }}>
                {list.map((g) => (
                  <SignalCard group={g} key={g.key} setups={feed?.setups} />
                ))}
                {signals.groups.length > shown ? (
                  <Button label="Show earlier signals" onPress={() => setShown((n) => n + PAGE)} variant="secondary" />
                ) : null}
              </View>
            )
          case 'setups_loading':
            return <Skeleton height={96} key={section} style={{ borderRadius: radius.lg }} />
          case 'summary':
          case 'list':
          case 'card':
            return feed ? <SetupsState feed={feed} hasTriggers={signalsState === 'triggers'} key={section} /> : null
          case 'empty':
            return <StateCard body={EMPTY_FEED_TEXT} icon="moon" key={section} title="No setups right now" />
          case 'explainer':
            return <Explainer key={section} />
        }
      })}
    </View>
  )
}

// One sentence, a link and the feed's single notice line, so it never fills the first screen (T-A5-12 item 5, T-A5-18
// item 3). The cards carry no notice of their own.
function Explainer() {
  return (
    <View style={{ gap: 6 }}>
      <T variant="meta">Triggers appear 5–10 min after the hourly close and are scored later from real candles.</T>
      <T
        accessibilityRole="link"
        onPress={() => router.push('/profile/methodology')}
        style={{ alignSelf: 'flex-start', minHeight: 32, paddingVertical: 6, textDecorationLine: 'underline' }}
        tone={color.ink}
        variant="meta"
      >
        How we test
      </T>
      <T variant="meta">{SIGNAL_NOTICE}</T>
    </View>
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
        // First on Discover (T-DT-05 A-14), so it reads at body size, not as a footnote.
        <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: 8 }}>
          <View style={{ paddingTop: 3 }}>
            <Icon name="info" size={16} tone={color.ink} />
          </View>
          <T style={{ flex: 1 }} tone={color.ink} variant="body">
            {view.text}
          </T>
        </View>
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

function StateCard({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <Section>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: color.paperSunk,
            borderRadius: radius.sm,
            height: 40,
            justifyContent: 'center',
            width: 40,
          }}
        >
          <Icon name={icon} size={19} tone={color.ink} />
        </View>
        <T style={{ flex: 1 }} variant="bodyStrong">
          {title}
        </T>
      </View>
      <T variant="body">{body}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="secondary" />
      </View>
    </Section>
  )
}
