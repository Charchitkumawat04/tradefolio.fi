import { View } from 'react-native'

import { signedMicroUsd } from '@/features/paper/paper-format'
import { color, space } from '@/theme/tokens'
import { Screen, SectionHead } from '@/ui/primitives'
import { T } from '@/ui/text'

import { BLOCK, breakSummaries } from './diary'
import { Grid, shortDate } from './diary-screen'
import { KeyValue } from './entry-screen'
import { DiaryLocked } from './paywall'
import { dateLabel } from './plan'
import { markSummarySeen } from './store'
import { WhenStoreReady } from './store-gate'
import { useDiaryAccess } from './use-access'
import { useDisciplineNow } from './use-discipline'
import { useEffect } from 'react'

// The 20-trade summary (T-PD-01 P3, PLAN_DIARY.md (d).3). Counted on the phone from the current journey's diary; no
// model call (criterion 9). The result comes last and small on purpose.

export function SummaryScreen() {
  const access = useDiaryAccess()
  if (access !== 'open') return <DiaryLocked access={access} />
  return (
    <WhenStoreReady>
      <SummaryOpen />
    </WhenStoreReady>
  )
}

function SummaryOpen() {
  const s = useDisciplineNow()
  const all = breakSummaries(s.diary)
  const count = all.length
  useEffect(() => {
    if (count > 0) markSummarySeen(count)
  }, [count])

  const b = all.at(-1)
  if (!b) {
    return (
      <Screen>
        <T variant="body">{`The summary comes after ${BLOCK} closed trades with a plan.`}</T>
      </Screen>
    )
  }

  return (
    <Screen gap={space[4]}>
      <View style={{ gap: space[1] }}>
        <T accessibilityRole="header" variant="claim">{`Journey ${s.journey}, trades ${b.from} to ${b.to}`}</T>
        <T tone={color.muted} variant="meta">{`${shortDate(b.firstTs, s.tz)} to ${dateLabel(b.lastTs, s.tz)}`}</T>
      </View>
      <View style={{ gap: 2 }}>
        <T variant="figure">{`${b.followed} of ${BLOCK}`}</T>
        <T tone={color.ink2} variant="note">
          followed the plan.
        </T>
      </View>
      <Grid cells={b.cells} />

      <SectionHead title="Checks you broke" />
      {b.breaks.length === 0 ? (
        <T variant="body">No check was broken in these 20 trades.</T>
      ) : (
        <View>
          {b.breaks.map((x) => (
            <KeyValue k={x.label} key={x.label} v={`${x.times} ${x.times === 1 ? 'time' : 'times'}`} />
          ))}
        </View>
      )}

      <SectionHead title="Result of the 20" />
      <View style={{ gap: space[1] }}>
        <T variant="bodyStrong">{`${signedMicroUsd(b.resultMicro)} after costs`}</T>
        <T tone={color.muted} variant="meta">
          Twenty trades are too few to show whether a setup works.
        </T>
      </View>
      <T tone={color.muted} variant="meta">
        Counted from your diary. Nothing here is an estimate.
      </T>
    </Screen>
  )
}
