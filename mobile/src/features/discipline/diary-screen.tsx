import { router } from 'expo-router'
import { Pressable, View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import { useJourneys } from '@/features/capital/use-capital'
import { EndingSoonLine } from '@/features/subscription/paywall-offer'
import { color, radius, space } from '@/theme/tokens'
import { Card, CardGroup, CardSection, Hero } from '@/ui/card'
import { CoinMark } from '@/ui/coin'
import {
  AppBar,
  Banner,
  Button,
  Icon,
  type IconName,
  Note,
  Notice,
  PressableRow,
  type QuickAction,
  QuickActions,
  Row,
  Screen,
} from '@/ui/primitives'
import { DIARY_TITLE } from '@/ui/tabs'
import { T } from '@/ui/text'

import {
  breakSummaries,
  type DiaryEntry,
  fourCell,
  type FourCell,
  noPlanCount,
  PROCESS_TEXT,
  processLabel,
  type ProcessLabel,
  processScore,
  resultText,
  scoreView,
  summaryProgress,
  unopenedBlocks,
  earlierJourneys,
  type EarlierJourney,
  tradeTitle,
} from './diary'
import { DiaryLocked } from './paywall'
import { DIARY_NEXT_STEP, timeLabel } from './plan'
import { useJourney } from './seams'
import { useDiscipline } from './store'
import { WhenStoreReady } from './store-gate'
import { useSeenBlocks } from './summary-seen'
import { useDiaryAccess } from './use-access'
import { useDisciplineNow } from './use-discipline'

// The Diary tab (T-PD-01, PLAN_DIARY.md (b).7 and (d).1). The score, the four cells, the list and the 20-trade count
// cover the current journey only. T-PD-25: the screen opens with the plan's state as one centred figure and a row of
// round actions under it; everything after is cards. Every fact, notice, number and action of the earlier screen is
// kept (the "My plan" row became the figure and the first action).

/** The round actions under the figure. Each opens a screen that was already reachable from here. */
const ACTIONS: QuickAction[] = [
  { icon: 'notebook-pen', label: 'My plan', onPress: () => router.push('/diary/plan') },
  { icon: 'compass', label: 'Signals', onPress: () => router.push('/discover') },
  { icon: 'plus', label: 'Paper trade', onPress: () => router.push('/play/new-trade') },
]

export const PROCESS_ICON: Record<ProcessLabel, { icon: IconName; tone: string }> = {
  broke: { icon: 'triangle-alert', tone: color.warn },
  followed: { icon: 'circle-check', tone: color.up },
  no_plan: { icon: 'circle-minus', tone: color.muted },
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function shortDate(sec: number, tz: number): string {
  const d = new Date((sec + tz * 60) * 1000)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

export function DiaryScreen() {
  const access = useDiaryAccess()
  if (access !== 'open') return <DiaryLocked access={access} tabRoot />
  return (
    <WhenStoreReady title={DIARY_TITLE}>
      <DiaryOpen />
    </WhenStoreReady>
  )
}

/** The earlier journeys of this wallet (T-PD-08 B8): the server's record joined with this phone's diary. */
export function useEarlierJourneys(): EarlierJourney[] {
  const d = useDiscipline()
  const current = useJourney()
  const server = useJourneys().data?.journeys ?? []
  return earlierJourneys(d.diary, current, server)
}

const openSummary = (journey: number, from: number) =>
  router.push({ params: { from: String(from), journey: String(journey) }, pathname: '/diary/summary' })

function DiaryOpen() {
  const s = useDisciplineNow()
  const { session } = useSignedIn()
  const seen = useSeenBlocks(session?.address ?? null)
  const earlier = useEarlierJourneys()
  // Read-only, below the current journey (T-PD-08 B8, PLAN_DIARY.md (j).5).
  const earlierRow =
    earlier.length > 0 ? (
      <CardGroup>
        <Row end={`${earlier.length}`} label="Earlier journeys" onPress={() => router.push('/diary/journeys')} />
      </CardGroup>
    ) : null
  const bar = <AppBar title={DIARY_TITLE} />
  // Development only: a long press on the figure opens the check preview (no signal may be current while testing).
  const preview = __DEV__ ? () => router.push('/diary/check-preview') : undefined

  if (s.readFailed) {
    return (
      <Screen floating={bar}>
        <Banner
          body="Nothing was deleted. Close the app and open it again."
          kind="error"
          title="Could not read your diary"
        />
      </Screen>
    )
  }

  if (!s.plan) {
    // (b).7: no plan yet.
    return (
      <Screen floating={bar} gap={space[4]}>
        <Pressable accessible={false} onLongPress={preview}>
          <Hero label="My plan" value="Not written" />
        </Pressable>
        <Card gap={space[3]}>
          <T accessibilityRole="header" variant="lead">
            Write your plan first
          </T>
          <T tone={color.muted} variant="body">
            Set limits to check and record paper trades.
          </T>
          <Button label="Write my plan" onPress={() => router.push('/diary/plan')} size="large" />
        </Card>
        <T style={{ textAlign: 'center' }} variant="meta">
          Following a plan can still mean a loss.
        </T>
      </Screen>
    )
  }

  const placed = s.diary.filter((e) => e.state !== 'not_placed').sort((a, b) => b.createdTs - a.createdTs)
  const limit = s.limits?.maxTradesPerDay ?? s.plan.plan.maxTradesPerDay ?? 0
  const atLimit = s.tradesToday >= limit

  const head = (
    <>
      {/* The plan's state: its version, and the journey it belongs to. The first action opens it. */}
      <Pressable accessible={false} onLongPress={preview}>
        <Hero label="My plan" sub={`Journey ${s.journey}`} value={`Version ${s.plan.version}`} />
      </Pressable>
      <QuickActions actions={ACTIONS} />
      <EndingSoonLine />
      {/* T-PD-28 B: the coach. ("My plan" is the figure and the first action since T-PD-25.) */}
      <CardGroup>
        <Row label="AI Coach" onPress={() => router.push('/diary/coach')} />
      </CardGroup>
      {atLimit ? (
        <Notice
          body={`You have placed ${s.tradesToday} of ${limit} trades. Paper orders open again at midnight.`}
          icon="circle-check"
          title="Done for today"
        />
      ) : (
        <Card>
          <View
            accessible
            style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 32 }}
          >
            <T tone={color.muted} variant="body">
              Today
            </T>
            <T variant="bodyStrong">{`${s.tradesToday} of ${limit} trades`}</T>
          </View>
        </Card>
      )}
    </>
  )

  if (placed.length === 0) {
    return (
      <Screen floating={bar} gap={space[4]}>
        {head}
        <Card gap={space[3]}>
          {/* Founder finding: with a plan and no trades, the first line is the next step, in one sentence. */}
          <T variant="bodyStrong">{DIARY_NEXT_STEP}</T>
          <T tone={color.muted} variant="body">
            No trades in your diary yet.
          </T>
          <Button label="Browse signals" onPress={() => router.push('/discover')} />
          {/* T-PD-16: signals can be days apart; a paper trade from your own idea is always possible. */}
          <Button label="New paper trade" onPress={() => router.push('/play/new-trade')} variant="secondary" />
        </Card>
        {earlierRow}
      </Screen>
    )
  }

  const score = processScore(s.diary)
  const view = scoreView(score)
  const cells = fourCell(s.diary)
  const summaries = breakSummaries(s.diary)
  const unopened = unopenedBlocks(summaries, s.journey, seen)
  const noPlan = noPlanCount(s.diary)

  return (
    <Screen floating={bar} gap={space[4]}>
      {head}

      <CardSection title="Process">
        <Card gap={space[3]}>
          <View style={{ gap: 2 }}>
            {view.figure ? <T variant="figure">{view.figure}</T> : null}
            <T tone={view.figure ? color.ink2 : color.muted} variant={view.figure ? 'note' : 'body'}>
              {view.line}
            </T>
          </View>
          <Grid cells={cells} />
          {noPlan > 0 ? (
            <T variant="meta">{`${noPlan} ${noPlan === 1 ? 'trade was' : 'trades were'} placed without a plan. ${noPlan === 1 ? 'It is' : 'They are'} not counted.`}</T>
          ) : null}
        </Card>
      </CardSection>

      {/* One row per block, by its exact range; a block is marked seen only when it is opened (T-PD-08 B8). */}
      {unopened.length > 0 ? (
        <Note
          action={
            <Button
              label={`Open trades ${unopened[0]!.from} to ${unopened[0]!.to}`}
              onPress={() => openSummary(s.journey, unopened[0]!.from)}
            />
          }
          title={`${unopened[0]!.to} trades closed`}
        />
      ) : null}
      {summaries.length > 0 ? (
        <CardGroup>
          {summaries.map((b) => (
            <Row
              end={unopened.includes(b) ? 'Not opened' : undefined}
              key={b.from}
              label={`Summary, trades ${b.from} to ${b.to}`}
              onPress={() => openSummary(s.journey, b.from)}
            />
          ))}
        </CardGroup>
      ) : null}
      <T variant="meta">{summaryProgress(score.closed)}</T>

      <CardSection title="Trades">
        <CardGroup>
          {placed.map((e) => (
            <TradeRow e={e} key={e.id} tz={s.tz} />
          ))}
        </CardGroup>
      </CardSection>
      {earlierRow}
      <T variant="meta">Virtual trades · on this phone</T>
    </Screen>
  )
}

export function TradeRow({ e, tz }: { e: DiaryEntry; tz: number }) {
  const p = processLabel(e)
  // T-PD-28: the position ("Long 3×") between the asset and the time.
  const when = tradeTitle(e, `${shortDate(e.createdTs, tz)}, ${timeLabel(e.createdTs, tz)}`)
  const result = resultText(e)
  const shownResult =
    result.startsWith('+') || result.startsWith('−') || result.startsWith('$') ? `Result: ${result}` : result
  return (
    <PressableRow
      accessibilityLabel={`${when}. ${PROCESS_TEXT[p]}. ${shownResult}.`}
      onPress={() => router.push({ params: { id: e.id }, pathname: '/diary/entry/[id]' })}
    >
      <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: space[4] }}>
        <CoinMark asset={e.asset} size={32} />
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bodyStrong">{when}</T>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
            <Icon name={PROCESS_ICON[p].icon} size={16} tone={PROCESS_ICON[p].tone} />
            <T variant="note">{PROCESS_TEXT[p]}</T>
          </View>
          <T tone={color.ink2} variant="note">
            {shownResult}
          </T>
        </View>
        <Icon name="chevron-right" size={20} tone={color.lineStrong} />
      </View>
    </PressableRow>
  )
}

/** The four cells (d).1: rows are process, columns are result; the two columns look the same. */
export function Grid({ cells }: { cells: FourCell }) {
  // T-PD-08 B11 (UXR P3.2): "Loss or flat" includes a result of exactly zero; the counts are unchanged.
  const cell = (label: string, result: 'profit' | 'loss', n: number, top: boolean, corner: object) => (
    <View
      accessibilityLabel={`${label}, ${result === 'profit' ? 'profit' : 'loss or flat'} after costs: ${n} ${n === 1 ? 'trade' : 'trades'}.`}
      accessible
      style={[{ backgroundColor: top ? color.brandTint : color.paperSunk, flex: 1, gap: 2, padding: space[3] }, corner]}
    >
      <T variant="meta">{label}</T>
      <T variant="figureSmall">{String(n)}</T>
    </View>
  )
  const r = radius.md
  return (
    <View style={{ gap: 2 }}>
      <T importantForAccessibility="no" style={{ paddingLeft: space[3] }} tone={color.muted} variant="meta">
        After costs
      </T>
      <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 2 }}>
        <T style={{ flex: 1, paddingLeft: space[3] }} variant="label">
          Profit
        </T>
        <T style={{ flex: 1, paddingLeft: space[3] }} variant="label">
          Loss or flat
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {cell('Followed the plan', 'profit', cells.followedProfit, true, { borderTopLeftRadius: r })}
        {cell('Followed the plan', 'loss', cells.followedLoss, true, { borderTopRightRadius: r })}
      </View>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {cell('Broke the plan', 'profit', cells.brokeProfit, false, { borderBottomLeftRadius: r })}
        {cell('Broke the plan', 'loss', cells.brokeLoss, false, { borderBottomRightRadius: r })}
      </View>
    </View>
  )
}
