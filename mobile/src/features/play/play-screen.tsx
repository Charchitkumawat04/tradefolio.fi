import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { PaperPortfolio } from '@/features/paper/paper-screen'
import { ChallengeCard } from '@/features/play/challenge-card'
import { PageHeader, Screen, Segmented } from '@/ui/primitives'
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
            Challenges use completed CoinGecko hourly history. The part after the cut-off is withheld by the server until you
            answer. No points, streaks or rankings.
          </T>
        </>
      ) : (
        <PaperPortfolio />
      )}
    </Screen>
  )
}
