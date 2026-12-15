import { router } from 'expo-router'
import { useEffect } from 'react'
import { View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import { signedMicroUsd } from '@/features/paper/paper-format'
import { color, space } from '@/theme/tokens'
import { Chip, Screen, SectionHead } from '@/ui/primitives'
import { T } from '@/ui/text'

import { BLOCK, blockKey, breakSummaries, forJourney } from './diary'
import { Grid, shortDate } from './diary-screen'
import { KeyValue } from './entry-screen'
import { DiaryLocked } from './paywall'
import { dateLabel, deviceTz } from './plan'
import { useJourney } from './seams'
import { useDiscipline } from './store'
import { markBlockSeen, useSeenBlocks } from './summary-seen'
import { useDiaryAccess } from './use-access'

// The 20-trade summary (T-PD-01 P3, PLAN_DIARY.md (d).3). Counted on the phone from one journey's diary; no model call
// (criterion 9). The result comes last and small on purpose. T-PD-08 B8: any block of any journey can be opened, it is
// labelled by its exact range, and only the block shown is marked seen.

export function SummaryScreen({ journey, from }: { journey?: number; from?: number }) {
  const access = useDiaryAccess()
  if (access !== 'open') return <DiaryLocked access={access} />
  return <SummaryOpen from={from} journey={journey} />
}

function SummaryOpen({ journey: asked, from }: { journey?: number; from?: number }) {
  const d = useDiscipline()
  const current = useJourney()
  const journey = asked ?? current
  const tz = deviceTz()
  const { session } = useSignedIn()
  const wallet = session?.address ?? null
  const seen = useSeenBlocks(wallet)
  const all = breakSummaries(forJourney(d.diary, journey))
  // The block asked for; else the first not yet opened; else the latest.
  const b = all.find((x) => x.from === from) ?? all.find((x) => !seen.includes(blockKey(journey, x.from))) ?? all.at(-1)
  const key = b ? blockKey(journey, b.from) : null
  useEffect(() => {
    if (key) markBlockSeen(wallet, key)
  }, [wallet, key])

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
        <T accessibilityRole="header" variant="claim">{`Journey ${journey}, trades ${b.from} to ${b.to}`}</T>
        <T tone={color.muted} variant="meta">{`${shortDate(b.firstTs, tz)} to ${dateLabel(b.lastTs, tz)}`}</T>
      </View>
      {all.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {all.map((x) => (
            <Chip
              accessibilityLabel={`Trades ${x.from} to ${x.to}${seen.includes(blockKey(journey, x.from)) ? '' : ', not opened yet'}`}
              key={x.from}
              label={`${x.from}–${x.to}`}
              onPress={() => router.setParams({ from: String(x.from), journey: String(journey) })}
              selected={x.from === b.from}
            />
          ))}
        </View>
      ) : null}
      <View style={{ gap: 2 }}>
        <T variant="figure">{`${b.followed} of ${BLOCK}`}</T>
        <T tone={color.ink2} variant="note">
          followed the plan.
        </T>
      </View>
      <Grid cells={b.cells} />

      <SectionHead
        spoken="Checks broken. A trade can break more than one."
        title="Checks broken · multiple per trade"
      />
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
