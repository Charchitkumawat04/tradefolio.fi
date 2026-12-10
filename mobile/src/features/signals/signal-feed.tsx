import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import type { AssetId } from '@/features/local/local-store'
import { SignalCard } from '@/features/signals/signal-card'
import { FIXTURE_SIGNALS } from '@/features/signals/signal-fixtures'
import { sortSignals } from '@/features/signals/signal-types'
import { color, radius } from '@/theme/tokens'
import { Button, Card, Eyebrow, Icon, type IconName, Segmented, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

type Preview = 'feed' | 'quiet' | 'stale'

// Discover's live signal feed (ADR 0003). Until /v1/signals v0.3 is live (T-A4-03) it renders labelled fixtures.
export function SignalFeed({ assets }: { assets: AssetId[] }) {
  const [preview, setPreview] = useState<Preview>('feed')
  const list = sortSignals(FIXTURE_SIGNALS.filter((s) => assets.includes(s.market_id.split('-')[0] as AssetId)))

  return (
    <View style={{ gap: 14 }}>
      <Card tone="tint" style={{ gap: 10 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
          <Eyebrow label="Live signals" />
          <Tag label="Fixture preview" />
        </View>
        <T variant="body">
          Rule triggers for SOL, BTC and ETH will appear here 5–10 minutes after each hourly close, each with its evidence grade
          from the locked test. The live feed is not connected yet; the cards below are fixtures, not market data.
        </T>
      </Card>

      <Segmented
        accessibilityLabel="Preview feed state"
        onChange={setPreview}
        options={[
          { key: 'feed', label: 'Triggers' },
          { key: 'quiet', label: 'Quiet' },
          { key: 'stale', label: 'Stale' },
        ]}
        value={preview}
      />

      {preview === 'feed' ? (
        list.length ? (
          list.map((s) => <SignalCard fixture key={s.id} signal={s} />)
        ) : (
          <StateCard body="Fixture text: none of the eight rules fired on the latest hourly close for the assets you follow." icon="moon" title="No rule triggered" />
        )
      ) : preview === 'quiet' ? (
        <StateCard
          body="Fixture text: none of the eight rules fired on the latest hourly close. That is normal; most hours have no trigger."
          icon="moon"
          title="No rule triggered this hour"
        />
      ) : (
        <StateCard
          body="Fixture text: the newest hourly bar is late or incomplete, so no signals are produced until data catches up. Charts stay visible with a stale label."
          icon="clock"
          title="Data is stale, signals paused"
          tone="amber"
        />
      )}
    </View>
  )
}

function StateCard({ icon, title, body, tone = 'grey' }: { icon: IconName; title: string; body: string; tone?: 'grey' | 'amber' }) {
  return (
    <Card dashed>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: tone === 'amber' ? color.amberTint : color.mint100,
            borderRadius: radius.tile,
            height: 40,
            justifyContent: 'center',
            width: 40,
          }}
        >
          <Icon name={icon} size={19} tone={tone === 'amber' ? color.amberInk : color.brand} />
        </View>
        <T style={{ flex: 1 }} variant="cardTitle">
          {title}
        </T>
        <Tag label="Fixture" />
      </View>
      <T variant="body">{body}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="light" />
      </View>
    </Card>
  )
}
