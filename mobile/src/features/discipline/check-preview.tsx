import { router } from 'expo-router'
import { View } from 'react-native'

import type { SignalRecord } from '@/features/data/api'
import { microUsd, ORDER_SIZES_USD, usdToMicro } from '@/features/paper/paper-format'
import { space } from '@/theme/tokens'
import { Button, Chip, Notice, Screen, Section } from '@/ui/primitives'
import { T } from '@/ui/text'

import { useOrderSize, usePlanCheck } from './order-check'
import { signalSubject } from './subject'
import { SAMPLE_PREFIX, sampleEntries } from './sample-diary'
import { useJourney } from './seams'
import { addEntry, currentPlan, getDiscipline, removeEntry } from './store'
import { deviceTz } from './plan'

// Development only (route diary/check-preview, wrapped in DevOnly): the pre-trade check of the order card, drawn for a
// fixed sample signal so its states can be seen when no signal is current. The button sends nothing.

const SAMPLE: SignalRecord = {
  config_digest: 'sample',
  data_cutoff_ts: 0,
  direction: 'LONG',
  entry_policy: 'next_open',
  horizon_bars: 24,
  id: 'sample-signal',
  market_id: 'SOL-USD-1H',
  observed_ts: 0,
  published_ts: 0,
  record_hash: 'sample',
  rule_name: 'Price moved back above its 72h average',
  sl_pct: 0.01,
  sl_price: 0,
  status: 'PUBLISHED',
  strategy_version: 'sample',
  tp_pct: 0.02,
  tp_price: 0,
}

export function CheckPreview() {
  const [sizeUsd, setSizeUsd] = useOrderSize()
  const plan = usePlanCheck(signalSubject(SAMPLE), sizeUsd)
  const journey = useJourney()
  const action = plan.button(`Place paper order · ${microUsd(usdToMicro(sizeUsd), 0)}`)
  return (
    <Screen gap={space[4]}>
      <Notice
        body="Development only. A sample SOL signal with a 1.0% stop and a 2.0% target. The button sends nothing."
        icon="info"
        title="Check preview"
      />
      {plan.offer}
      <Section>
        <T accessibilityRole="header" variant="bodyStrong">
          Paper trade this signal
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ORDER_SIZES_USD.map((v) => (
            <Chip
              accessibilityLabel={`${microUsd(usdToMicro(v), 0)} virtual`}
              key={v}
              label={microUsd(usdToMicro(v), 0)}
              onPress={() => setSizeUsd(v)}
              selected={sizeUsd === v}
            />
          ))}
        </View>
        {plan.block}
        {plan.after}
        {plan.banner}
        <Button
          disabled={action.disabled}
          icon="receipt"
          label={action.label}
          onPress={() => plan.onPress(async () => ({ kind: 'aborted' }))}
          variant={action.variant}
        />
        {plan.line}
      </Section>
      <Button
        label="Add 21 sample trades to the diary"
        onPress={() => {
          const st = getDiscipline()
          const v = currentPlan(st)
          if (!v) return
          // Into the scope on screen (T-PD-08 A1 refuses another wallet's entry); '' is the signed-out scope.
          const wallet = st.wallet ?? ''
          for (const e of sampleEntries(v, Math.floor(Date.now() / 1000), deviceTz(), journey, wallet)) addEntry(e)
        }}
        variant="secondary"
      />
      <Button
        label="Remove the sample trades"
        onPress={() => {
          for (const e of getDiscipline().diary) if (e.id.startsWith(SAMPLE_PREFIX)) removeEntry(e.id)
        }}
        variant="text"
      />
      {/* Development only: the T-PD-04 wallet screens, whose entries in Play and Profile need a session. */}
      <Button label="Open the pay screen" onPress={() => router.push('/play/pay')} variant="text" />
      <Button label="Open the journey commitment" onPress={() => router.push('/play/journey-commit')} variant="text" />
      <Button label="Open the kill switch" onPress={() => router.push('/profile/kill-switch')} variant="text" />
      <Button label="Open plan access" onPress={() => router.push('/profile/plan-access')} variant="text" />
    </Screen>
  )
}
