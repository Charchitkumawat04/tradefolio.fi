import { router } from 'expo-router'
import { Pressable, View } from 'react-native'

import { EndingSoonLine } from '@/features/subscription/paywall-offer'
import { color, radius, space } from '@/theme/tokens'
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
  Row,
  Screen,
  SectionHead,
} from '@/ui/primitives'
import { T } from '@/ui/text'

import {
  BLOCK,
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
} from './diary'
import { DiaryLocked } from './paywall'
import { timeLabel } from './plan'
import { WhenStoreReady } from './store-gate'
import { useDiaryAccess } from './use-access'
import { useDisciplineNow } from './use-discipline'

// The Diary tab (T-PD-01, PLAN_DIARY.md (b).7 and (d).1). The score, the four cells, the list and the 20-trade count
// cover the current journey only.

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
    <WhenStoreReady title="Diary">
      <DiaryOpen />
    </WhenStoreReady>
  )
}

function DiaryOpen() {
  const s = useDisciplineNow()
  const journeyTag = <T tone={color.muted} variant="meta">{`Journey ${s.journey}`}</T>

  if (s.readFailed) {
    return (
      <Screen header={<AppBar title="Diary" />}>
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
      <Screen gap={space[4]} header={<AppBar title="Diary" />}>
        <Pressable onLongPress={__DEV__ ? () => router.push('/diary/check-preview') : undefined}>
          <T accessibilityRole="header" style={{ marginTop: space[4] }} variant="lead">
            Write your plan first
          </T>
        </Pressable>
        <T tone={color.muted} variant="body">
          Decide your size, your stop and your daily limit while you are calm. The app then checks each paper trade
          against them and keeps a diary of whether you followed your plan.
        </T>
        <Button label="Write my plan" onPress={() => router.push('/diary/plan')} size="large" />
        <T style={{ textAlign: 'center' }} variant="meta">
          A good trade here means one that followed your plan. It can still lose.
        </T>
      </Screen>
    )
  }

  const placed = s.diary.filter((e) => e.state !== 'not_placed').sort((a, b) => b.createdTs - a.createdTs)
  const limit = s.limits?.maxTradesPerDay ?? s.plan.plan.maxTradesPerDay ?? 0
  const atLimit = s.tradesToday >= limit

  const head = (
    <>
      <EndingSoonLine />
      <Row end={`Version ${s.plan.version}`} label="My plan" onPress={() => router.push('/diary/plan')} />
      {atLimit ? (
        <Notice
          body={`You have placed ${s.tradesToday} of ${limit} trades. Your plan stops here. Paper orders open again at midnight.`}
          icon="circle-check"
          title="Done for today"
        />
      ) : (
        <Pressable
          // Development only: a long press opens the check preview (no signal may be current while testing).
          onLongPress={__DEV__ ? () => router.push('/diary/check-preview') : undefined}
          style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 48 }}
        >
          <T tone={color.muted} variant="body">
            Today
          </T>
          <T variant="bodyStrong">{`${s.tradesToday} of ${limit} trades`}</T>
        </Pressable>
      )}
    </>
  )

  if (placed.length === 0) {
    return (
      <Screen gap={space[4]} header={<AppBar right={journeyTag} title="Diary" />}>
        {head}
        <View style={{ gap: space[2], marginTop: space[4] }}>
          <T variant="bodyStrong">No trades in your diary yet.</T>
          <T tone={color.muted} variant="body">
            Place a paper trade from any signal. It is checked against your plan and written here.
          </T>
        </View>
        <Button label="Browse signals" onPress={() => router.push('/discover')} />
      </Screen>
    )
  }

  const score = processScore(s.diary)
  const view = scoreView(score)
  const cells = fourCell(s.diary)
  const summaries = breakSummaries(s.diary)
  const unopened = summaries.length > s.summariesSeen
  const noPlan = noPlanCount(s.diary)

  return (
    <Screen gap={space[4]} header={<AppBar right={journeyTag} title="Diary" />}>
      {head}

      <SectionHead title="Process" />
      <View style={{ gap: 2 }}>
        {view.figure ? <T variant="figure">{view.figure}</T> : null}
        <T tone={view.figure ? color.ink2 : color.muted} variant={view.figure ? 'note' : 'body'}>
          {view.line}
        </T>
      </View>
      <Grid cells={cells} />
      <T variant="meta">Rows are your process. Columns are the result after costs. Only the rows are up to you.</T>
      {noPlan > 0 ? (
        <T variant="meta">{`${noPlan} ${noPlan === 1 ? 'trade was' : 'trades were'} placed without a plan. ${noPlan === 1 ? 'It is' : 'They are'} not counted.`}</T>
      ) : null}

      {unopened ? (
        <Note
          action={<Button label="Open summary" onPress={() => router.push('/diary/summary')} />}
          title={`${summaries.length * BLOCK} trades closed`}
        >
          See which checks you kept and which you broke.
        </Note>
      ) : summaries.length > 0 ? (
        <Row
          end={`Trades ${summaries.at(-1)!.from} to ${summaries.at(-1)!.to}`}
          label={`Last ${BLOCK} trades`}
          onPress={() => router.push('/diary/summary')}
        />
      ) : null}
      {!unopened ? <T variant="meta">{summaryProgress(score.closed)}</T> : null}

      <SectionHead title="Trades" />
      <View>
        {placed.map((e) => (
          <TradeRow e={e} key={e.id} tz={s.tz} />
        ))}
      </View>
      <T variant="meta">Kept on this phone. Paper trades are virtual.</T>
    </Screen>
  )
}

function TradeRow({ e, tz }: { e: DiaryEntry; tz: number }) {
  const p = processLabel(e)
  const when = `${e.asset} · ${shortDate(e.createdTs, tz)}, ${timeLabel(e.createdTs, tz)}`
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
  const cell = (label: string, result: 'profit' | 'loss', n: number, top: boolean, corner: object) => (
    <View
      accessibilityLabel={`${label}, ${result}: ${n} ${n === 1 ? 'trade' : 'trades'}.`}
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
      <View style={{ flexDirection: 'row', gap: 2 }}>
        <T style={{ flex: 1, paddingLeft: space[3] }} variant="label">
          Profit
        </T>
        <T style={{ flex: 1, paddingLeft: space[3] }} variant="label">
          Loss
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
