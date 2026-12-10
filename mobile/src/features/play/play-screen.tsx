import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { ChallengeCard } from '@/features/play/challenge-card'
import { color, radius } from '@/theme/tokens'
import { Gradient } from '@/ui/gradient'
import { Button, Card, Eyebrow, Icon, type IconName, PageHeader, Screen, Segmented, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

type Sub = 'challenges' | 'portfolio'

export function PlayScreen() {
  const params = useLocalSearchParams<{ view?: string }>()
  const [sub, setSub] = useState<Sub>(params.view === 'portfolio' ? 'portfolio' : 'challenges')
  return (
    <Screen header={<PageHeader kicker="Practise without money" title="Play" />}>
      <Segmented
        accessibilityLabel="Play views"
        onChange={setSub}
        options={[
          { key: 'challenges', label: 'Challenges' },
          { key: 'portfolio', label: 'Paper portfolio' },
        ]}
        value={sub}
      />
      {sub === 'challenges' ? (
        <>
          <ChallengeCard />
          <T variant="micro">
            Challenges use completed CoinGecko hourly history. The future part is withheld by the server until you answer. Cases
            include rises, falls and sideways moves.
          </T>
        </>
      ) : (
        <PaperEmpty />
      )}
    </Screen>
  )
}

// Designed empty state only; the paper endpoints arrive with T-A4-02.
function PaperEmpty() {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ borderRadius: radius.card, gap: 12, overflow: 'hidden', padding: 20 }}>
        <Gradient glow name="cta" radius={radius.card} />
        <Eyebrow label="Paper portfolio" onDark />
        <T variant="title" tone="#fff">
          No paper trades yet.
        </T>
        <T variant="body" tone={color.onDark}>
          Virtual orders will fill at the next completed hourly bar, with fees and slippage modelled. No real money is ever
          involved.
        </T>
        <View style={{ alignSelf: 'flex-start' }}>
          <Tag label="Arrives in the next build" tone="mint" />
        </View>
      </View>

      <Card>
        <T accessibilityRole="header" variant="bodyStrong">
          How a paper trade moves
        </T>
        <Step icon="clock" text="Pending until the next hourly bar opens" title="Pending" />
        <Step icon="activity" text="Open with your stop-loss, take-profit and time limit" title="Open" />
        <Step icon="flag" text="Closed by target, stop, timeout or by you; net of fees" title="Closed" />
        <T variant="small">Reset is always available and asks you to confirm first.</T>
      </Card>

      <Button icon="compass" label="Browse markets" onPress={() => router.push('/discover')} variant="light" />
    </View>
  )
}

function Step({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
      <View
        style={{ alignItems: 'center', backgroundColor: color.mint100, borderRadius: radius.tile, height: 36, justifyContent: 'center', width: 36 }}
      >
        <Icon name={icon} size={16} tone={color.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="bodyStrong">{title}</T>
        <T variant="small">{text}</T>
      </View>
    </View>
  )
}
