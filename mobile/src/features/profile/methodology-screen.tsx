import { View } from 'react-native'

import { BackButton } from '@/features/discover/market-screen'
import { color } from '@/theme/tokens'
import { Attribution, Card, Icon, type IconName, Screen } from '@/ui/primitives'
import { T } from '@/ui/text'

const POINTS: { icon: IconName; title: string; body: string }[] = [
  {
    body: 'SOL, BTC and ETH hourly bars from CoinGecko. Only completed bars are used; the forming hour is never shown or tested.',
    icon: 'database',
    title: 'Data',
  },
  {
    body: 'Each rule is defined before testing and replayed on history with fees and slippage. Selection and the final test use separate periods, and the final test runs once.',
    icon: 'repeat',
    title: 'Testing',
  },
  {
    body: 'Cards show how often the target, the stop or the time limit came first in past cases, with the sample size. That is a record of the past, not a probability of the future.',
    icon: 'bar-chart-2',
    title: 'What the numbers mean',
  },
  {
    body: 'If no rule clears the bar, the app says so. A "no reliable setup" result is a valid answer, not an error.',
    icon: 'minus-circle',
    title: 'No forced signals',
  },
  {
    body: 'Everything is paper trading. Prices are aggregated indices, not venue prices you could trade at. Nothing here is financial advice.',
    icon: 'shield',
    title: 'Limits',
  },
]

export function MethodologyScreen() {
  return (
    <Screen
      header={
        <View style={{ gap: 14 }}>
          <BackButton />
          <T accessibilityRole="header" variant="display">
            How we
            <T variant="serif" style={{ fontSize: 36, lineHeight: 40 }}>
              {' '}
              test
            </T>
          </T>
          <T variant="lead">Plain rules, real history, costs included, and an honest answer when there is no edge.</T>
        </View>
      }
    >
      {POINTS.map((p) => (
        <Card key={p.title}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <Icon name={p.icon} size={18} tone={color.brand} />
            <T variant="cardTitle">{p.title}</T>
          </View>
          <T variant="body">{p.body}</T>
        </Card>
      ))}
      <T variant="small">The full protocol is fixed in the project&apos;s research record before any result is published.</T>
      <Attribution />
    </Screen>
  )
}
