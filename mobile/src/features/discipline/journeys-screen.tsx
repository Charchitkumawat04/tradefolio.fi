import { router } from 'expo-router'

import { microUsd } from '@/features/paper/paper-format'
import { color, space } from '@/theme/tokens'
import { Card, CardGroup, CardSection } from '@/ui/card'
import { Row, Screen } from '@/ui/primitives'
import { T } from '@/ui/text'

import { breakSummaries, type EarlierJourney, forJourney } from './diary'
import { TradeRow, useEarlierJourneys } from './diary-screen'
import { KeyValue } from './entry-screen'
import { DiaryLocked } from './paywall'
import { deviceTz } from './plan'
import { useDiscipline } from './store'
import { useDiaryAccess } from './use-access'

// Earlier journeys (T-PD-08 B8, PLAN_DIARY.md (j).5, UXR P2.8): read-only. Without `journey`, one block per ended
// journey with its capital, final equity and its own "Followed the plan" count; with it, that journey's entries and
// summaries. Nothing here can be edited or restarted.

const followedText = (j: EarlierJourney) =>
  j.closed === 0 ? 'No closed trades with a plan' : `${j.followed} of ${j.closed}`

export function JourneysScreen({ journey }: { journey?: number }) {
  const access = useDiaryAccess()
  if (access !== 'open') return <DiaryLocked access={access} />
  return journey === undefined ? <JourneyList /> : <JourneyEntries journey={journey} />
}

function JourneyList() {
  const list = useEarlierJourneys()
  if (list.length === 0) {
    return (
      <Screen>
        <Card>
          <T variant="body">No earlier journeys.</T>
        </Card>
      </Screen>
    )
  }
  return (
    <Screen gap={space[4]}>
      {list.map((j) => (
        // T-PD-25: one card per ended journey; the whole card opens its trades.
        <Card
          accessibilityLabel={`Journey ${j.journey}. Opens its trades.`}
          gap={space[1]}
          key={j.journey}
          onPress={() => router.push({ params: { journey: String(j.journey) }, pathname: '/diary/journeys' })}
        >
          <T accessibilityRole="header" variant="verdict">{`Journey ${j.journey}`}</T>
          <KeyValue k="Capital" v={j.capitalMicro === null ? 'Not on this phone' : microUsd(j.capitalMicro)} />
          <KeyValue
            k="Final equity"
            v={j.finalEquityMicro === null ? 'Not on this phone' : microUsd(j.finalEquityMicro)}
          />
          <KeyValue k="Followed the plan" v={followedText(j)} />
        </Card>
      ))}
      <T tone={color.muted} variant="meta">
        Read-only. Paper trades are virtual.
      </T>
    </Screen>
  )
}

function JourneyEntries({ journey }: { journey: number }) {
  const d = useDiscipline()
  const tz = deviceTz()
  const entries = forJourney(d.diary, journey)
    .filter((e) => e.state !== 'not_placed')
    .sort((a, b) => b.createdTs - a.createdTs)
  const summaries = breakSummaries(forJourney(d.diary, journey))
  return (
    <Screen gap={space[4]}>
      <T accessibilityRole="header" variant="lead">{`Journey ${journey}`}</T>
      {summaries.length > 0 ? (
        <CardGroup>
          {summaries.map((b) => (
            <Row
              end={`Trades ${b.from} to ${b.to}`}
              key={b.from}
              label="Summary"
              onPress={() =>
                router.push({ params: { from: String(b.from), journey: String(journey) }, pathname: '/diary/summary' })
              }
            />
          ))}
        </CardGroup>
      ) : null}
      <CardSection title="Trades">
        {entries.length === 0 ? (
          <Card>
            <T tone={color.muted} variant="body">
              No trades from this journey on this phone.
            </T>
          </Card>
        ) : (
          <CardGroup>
            {entries.map((e) => (
              <TradeRow e={e} key={e.id} tz={tz} />
            ))}
          </CardGroup>
        )}
      </CardSection>
    </Screen>
  )
}
