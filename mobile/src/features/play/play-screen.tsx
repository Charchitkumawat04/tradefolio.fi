import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { LearnList } from '@/features/learn/learn-list'
import { LEARN_TITLE } from '@/features/learn/lessons'
import { PaperPortfolio } from '@/features/paper/paper-screen'
import { AppBar, Screen, Segmented } from '@/ui/primitives'

// T-PD-24: Learn replaces the historical challenge.
type Sub = 'learn' | 'portfolio'

export function PlayScreen() {
  const params = useLocalSearchParams<{ view?: string }>()
  const [sub, setSub] = useState<Sub>(params.view === 'portfolio' ? 'portfolio' : 'learn')
  // T-PD-16: coming back with view=portfolio (after placing a new paper trade) shows the portfolio, even when this
  // screen was already mounted underneath.
  const [seenView, setSeenView] = useState(params.view)
  if (seenView !== params.view) {
    setSeenView(params.view)
    if (params.view === 'portfolio') setSub('portfolio')
    // T-PD-25 §4: the introduction's "Start with Learn" opens the Learn view, also when Play was already open.
    if (params.view === 'learn') setSub('learn')
  }
  return (
    <Screen floating={<AppBar title="Play" />}>
      <Segmented
        accessibilityLabel="Play views"
        onChange={setSub}
        options={[
          { key: 'learn', label: LEARN_TITLE },
          { key: 'portfolio', label: 'Paper portfolio' },
        ]}
        value={sub}
      />
      {sub === 'learn' ? <LearnList /> : <PaperPortfolio />}
    </Screen>
  )
}
