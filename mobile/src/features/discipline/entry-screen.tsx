import { router } from 'expo-router'
import { View } from 'react-native'

import { EXIT_TEXT, PENDING_FILL_LINE, priceMicro, signedMicroUsd } from '@/features/paper/paper-format'
import { usePortfolio } from '@/features/paper/use-paper'
import { GradeBadge } from '@/features/signals/signal-card'
import { SIGNAL_NOTICE } from '@/features/signals/signal-types'
import { color, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { CoinMark } from '@/ui/coin'
import { Icon, type IconName, Screen, SectionHead } from '@/ui/primitives'
import { T } from '@/ui/text'

import { ROW_NAME } from './check'
import { entryNote, entryPosition, PROCESS_TEXT, processLabel, resultText } from './diary'
import { PROCESS_ICON, shortDate } from './diary-screen'
import { DiaryLocked } from './paywall'
import { dateLabel, deviceTz, timeLabel, usd } from './plan'
import { useDiscipline } from './store'
import { WhenStoreReady } from './store-gate'
import { entryRowText, isOwnIdea } from './subject'
import { OWN_IDEA_NOTICE } from '@/features/paper/own-idea'
import { useDiaryAccess } from './use-access'

// One diary entry (T-PD-01 P3, PLAN_DIARY.md (d).2). Read-only: the entry records what was known at entry.

const ROW_ICON: Record<'pass' | 'mismatch' | 'hard', { icon: IconName; tone: string; words: string }> = {
  hard: { icon: 'octagon-x', tone: color.down, words: 'Past a hard limit.' },
  mismatch: { icon: 'triangle-alert', tone: color.warn, words: 'Does not match.' },
  pass: { icon: 'circle-check', tone: color.up, words: 'Passes.' },
}

const EXIT_SHORT = {
  GAP: 'data gap',
  LIQUIDATED: 'liquidated',
  MANUAL: 'closed by you',
  SL: 'stop',
  TIMEOUT: 'time limit',
  TP: 'target',
} as const

/** A key and value row. The two values sit in separate rows, never joined into one sentence or badge. */
export function KeyValue({ k, v, icon }: { k: string; v: string; icon?: { icon: IconName; tone: string } }) {
  return (
    <View
      accessibilityLabel={`${k}: ${v}`}
      accessible
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: space[3],
        justifyContent: 'space-between',
        minHeight: 40,
      }}
    >
      <T style={{ flex: 1 }} tone={color.muted} variant="body">
        {k}
      </T>
      <View style={{ alignItems: 'center', flexDirection: 'row', flexShrink: 0, gap: 6, maxWidth: '60%' }}>
        {icon ? <Icon name={icon.icon} size={16} tone={icon.tone} /> : null}
        <T style={{ flexShrink: 1, textAlign: 'right' }} variant="bodyStrong">
          {v}
        </T>
      </View>
    </View>
  )
}

export function EntryScreen({ id }: { id: string }) {
  const access = useDiaryAccess()
  if (access !== 'open') return <DiaryLocked access={access} />
  return (
    <WhenStoreReady>
      <EntryOpen id={id} />
    </WhenStoreReady>
  )
}

function EntryOpen({ id }: { id: string }) {
  const d = useDiscipline()
  const tz = deviceTz()
  // T-PD-08 A1: an entry opened by id is shown only if it belongs to the wallet signed in now.
  const e = d.diary.find((x) => x.id === id && x.wallet === (d.wallet ?? ''))
  const portfolio = usePortfolio()

  if (!e) {
    return (
      <Screen>
        <Card>
          <T variant="body">This entry is not on this phone.</T>
        </Card>
      </Screen>
    )
  }

  const order = e.orderId ? portfolio.data?.orders.find((o) => o.id === e.orderId) : undefined
  const p = processLabel(e)
  const note = entryNote(e)

  // Figures straight from the paper engine; rows without a value yet are left out.
  const trade: [string, string][] = []
  if (order?.entry_ts) trade.push(['Filled', `${shortDate(order.entry_ts, tz)}, ${timeLabel(order.entry_ts, tz)}`])
  if (order?.entry_price) trade.push(['Entry', priceMicro(order.entry_price)])
  if (order?.entry_ts && order.sl_price && order.tp_price)
    trade.push(['Stop / target', `${priceMicro(order.sl_price)} / ${priceMicro(order.tp_price)}`])
  if (order?.status === 'CLOSED' && order.exit_ts)
    trade.push([
      'Closed',
      `${shortDate(order.exit_ts, tz)}, ${timeLabel(order.exit_ts, tz)}${order.exit_reason ? `, ${EXIT_SHORT[order.exit_reason]}` : ''}`,
    ])
  if (order?.exit_price) trade.push(['Exit', priceMicro(order.exit_price)])
  if (order && order.fees_micro_usd > 0) trade.push(['Fees', priceMicro(order.fees_micro_usd)])
  if (order?.status === 'CLOSED' && order.pnl_micro_usd != null)
    trade.push(['Result after costs', signedMicroUsd(order.pnl_micro_usd)])

  return (
    <Screen gap={space[4]}>
      <View style={{ gap: space[1] }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
          <CoinMark asset={e.asset} size={28} />
          <T accessibilityRole="header" variant="claim">{`${e.asset} paper trade`}</T>
        </View>
        <T tone={color.muted} variant="meta">
          {`Journey ${e.journey ?? 1} · Placed ${dateLabel(e.createdTs, tz)}, ${timeLabel(e.createdTs, tz)} · ${entryPosition(e, order)} · ${usd(e.sizeUsd)}`}
        </T>
      </View>

      {/* T-PD-25: each part of the entry is a card with its heading inside. */}
      {/* Two separate rows, never one verdict (T-PD-08 B4): following the plan is not called a good trade. */}
      <Card gap={space[2]}>
        <View>
          <KeyValue icon={PROCESS_ICON[p]} k="Process" v={PROCESS_TEXT[p]} />
          <KeyValue k="Result" v={resultText(e)} />
          {/* T-PD-18: when a pending order's fill shows. */}
          {e.state === 'placed' && e.orderStatus === 'PENDING' ? <T variant="meta">{PENDING_FILL_LINE}</T> : null}
        </View>
        {note ? (
          <T tone={color.ink2} variant="note">
            {note}
          </T>
        ) : null}
      </Card>

      {e.reasoning ? (
        <Card>
          <SectionHead title="Why this trade" />
          <T variant="body">{`“${e.reasoning}”`}</T>
        </Card>
      ) : null}

      {e.planVersion !== null ? (
        <Card gap={space[3]}>
          <SectionHead title="Checks at entry" />
          {/* T-PD-08 B10 (UXR cuts 16–20): one line for the override and the version checked against. */}
          <T tone={color.muted} variant="meta">
            {e.confirmedBreak ? `Override confirmed · plan v${e.planVersion}` : `Plan v${e.planVersion}`}
          </T>
          <View style={{ gap: space[3] }}>
            {e.rows.map((r) => (
              <View
                accessibilityLabel={`${ROW_ICON[r.state].words} ${ROW_NAME[r.id]}. ${entryRowText(e, r)}`}
                accessible
                key={r.id}
                style={{ flexDirection: 'row', gap: space[2] }}
              >
                <View style={{ paddingTop: 1 }}>
                  <Icon name={ROW_ICON[r.state].icon} size={18} tone={ROW_ICON[r.state].tone} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="noteStrong">{ROW_NAME[r.id]}</T>
                  <T tone={color.ink2} variant="note">
                    {entryRowText(e, r)}
                  </T>
                </View>
              </View>
            ))}
            {e.rules.map((r) => (
              <View
                accessibilityLabel={`${r.ticked ? 'Ticked.' : 'Not ticked.'} Rule ${r.n}: ${r.text}`}
                accessible
                key={r.id}
                style={{ flexDirection: 'row', gap: space[2] }}
              >
                <View style={{ paddingTop: 1 }}>
                  <Icon
                    name={r.ticked ? 'circle-check' : 'triangle-alert'}
                    size={18}
                    tone={r.ticked ? color.up : color.warn}
                  />
                </View>
                <T style={{ flex: 1 }} variant="note">{`Rule ${r.n}: ${r.text}`}</T>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {trade.length > 0 ? (
        <Card>
          <SectionHead title="The trade" />
          <View>
            {trade.map(([k, v]) => (
              <KeyValue k={k} key={k} v={v} />
            ))}
          </View>
          {order?.status === 'CLOSED' && order.exit_reason ? (
            <T variant="meta">{`${EXIT_TEXT[order.exit_reason]}.`}</T>
          ) : null}
        </Card>
      ) : null}

      {isOwnIdea(e) ? (
        <Card>
          {/* T-PD-16: no signal behind it, so no link to one. */}
          <SectionHead title="The idea" />
          <T variant="bodyStrong">{`${e.asset} · ${e.claim}`}</T>
        </Card>
      ) : (
        <Card
          accessibilityLabel={`${e.asset}, ${e.claim}. Opens the signal.`}
          onPress={() => router.push({ params: { id: e.signalId }, pathname: '/discover/signal/[id]' })}
        >
          <SectionHead title="The signal" />
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
            <T style={{ flex: 1 }} variant="bodyStrong">{`${e.asset} · ${e.claim}`}</T>
            <Icon name="chevron-right" size={20} tone={color.lineStrong} />
          </View>
        </Card>
      )}
      {/* The grade saved when the trade was placed; an older entry without one shows none rather than today's. */}
      {e.grade ? <GradeBadge grade={e.grade} withKind /> : null}
      <T variant="meta">{isOwnIdea(e) ? OWN_IDEA_NOTICE : SIGNAL_NOTICE}</T>
    </Screen>
  )
}
