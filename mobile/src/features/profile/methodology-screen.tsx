import { View } from 'react-native'

import { color } from '@/theme/tokens'
import { Attribution, Icon, Screen, Section, type IconName } from '@/ui/primitives'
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
    icon: 'chart-candlestick',
    title: 'What the numbers mean',
  },
  {
    body: 'If no rule clears the bar, the app says so. A "no reliable setup" result is a valid answer, not an error.',
    icon: 'circle-minus',
    title: 'No forced signals',
  },
  {
    body: 'A live signal is one of the same eight tested rules firing on a just-completed hourly bar, shown with its evidence grade. Rules that failed the test are labelled "No edge after costs", never shown as signals to act on. Every trigger is recorded and resolved later, losses included.',
    icon: 'radio',
    title: 'Live signals',
  },
  {
    body: "Paper trading by default. Signing in moves no funds. Existing paper portfolios keep their starting capital. For a new portfolio or a kill-switch restart, you approve a real Solana transaction. It records your wallet address, journey number and virtual capital publicly and costs a network fee in SOL. For your first portfolio it sends no money to anyone. A restart after the kill switch costs 5 USDC. Capital is fixed for that journey. The plan and diary are an optional payment for 30 days. Optional spot swap from your own wallet is coming soon. Prices are aggregated indices, not venue prices you could trade at. Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps.",
    icon: 'shield',
    title: 'Limits',
  },
]

export function MethodologyScreen() {
  return (
    <Screen
      header={
        <View style={{ gap: 14 }}>
          <T variant="body">Plain rules, real history, costs included, and an honest answer when there is no edge.</T>
        </View>
      }
    >
      {POINTS.map((p) => (
        <Section key={p.title}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <Icon name={p.icon} size={18} tone={color.ink} />
            <T variant="bodyStrong">{p.title}</T>
          </View>
          <T variant="body">{p.body}</T>
        </Section>
      ))}
      <T variant="meta">
        The full protocol is fixed in the project&apos;s research record before any result is published.
      </T>
      <Attribution />
    </Screen>
  )
}
