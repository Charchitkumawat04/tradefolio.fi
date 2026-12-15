import { router } from 'expo-router'
import { View } from 'react-native'

import { SignInPanel } from '@/features/auth/sign-in-panel'
import { EndedLine, PAY_ROUTE, PaywallOffer, usePriceText } from '@/features/subscription/paywall-offer'
import { usePaymentOutstanding } from '@/features/subscription/use-subscription'
import { color, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { AppBar, Button, Icon, type IconName, Notice, Screen, Skeleton } from '@/ui/primitives'
import { DIARY_TITLE } from '@/ui/tabs'
import { T } from '@/ui/text'

import type { DiaryAccess } from './access'

// What a non-subscriber sees in place of the Diary tab and My plan when EXPO_PUBLIC_DIARY_PAYWALL is on
// (PLAN_DIARY.md (e).1, wording T-PD-07 with QAS's corrections). The price block, the Pay button and its closed and
// error states are T-PD-04's PaywallOffer: the amount is the backend's, never typed in the app.

// T-PD-08 B10 (UXR cut 25): one short line each; the T-PD-07 facts stay.
const LINES: { icon: IconName; title: string; body: string }[] = [
  { body: 'Size, stop, limits, hours and rules', icon: 'notebook-pen', title: 'My plan' },
  { body: 'Paper orders block at loss and daily limits', icon: 'circle-check', title: 'The check' },
  {
    body: 'Plan followed? · Result after costs. Trades without a plan aren’t graded.',
    icon: 'receipt',
    title: 'The diary',
  },
]

export function DiaryLocked({ access, tabRoot }: { access: Exclude<DiaryAccess, 'open'>; tabRoot?: boolean }) {
  const outstanding = usePaymentOutstanding()
  const price = usePriceText()
  const header = tabRoot ? <AppBar title={DIARY_TITLE} /> : undefined

  if (access === 'checking') {
    return (
      <Screen floating={header} gap={space[4]}>
        <View style={{ gap: space[3] }}>
          <Skeleton height={28} />
          <Skeleton height={72} />
        </View>
      </Screen>
    )
  }

  if (outstanding) {
    // A payment may be on Solana and is not settled: its state, not the offer, every time until it is ((e).1).
    return (
      <Screen floating={header} gap={space[4]}>
        <Notice
          action={<Button label="See the payment" onPress={() => router.push(PAY_ROUTE)} />}
          body="Do not pay again. Open it to see whether Solana has confirmed it."
          icon="clock"
          title="Your payment is being checked"
        />
      </Screen>
    )
  }

  return (
    <Screen floating={header} gap={space[4]}>
      <EndedLine />
      {/* T-PD-25: the offer's heading and its three parts are one card; the sign-in or the price follows. */}
      <Card gap={space[4]}>
        <View style={{ gap: space[2] }}>
          <T accessibilityRole="header" variant="lead">
            A plan you are held to
          </T>
          <T variant="body">
            {`${price ? `${price} buys 30 days. ` : ''}With an active subscription and a saved plan, the app checks paper orders against your plan.`}
          </T>
        </View>
        {LINES.map((l) => (
          <View key={l.title} style={{ flexDirection: 'row', gap: space[3] }}>
            <View style={{ paddingTop: 1 }}>
              <Icon name={l.icon} size={20} tone={color.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="noteStrong">{l.title}</T>
              <T variant="note">{l.body}</T>
            </View>
          </View>
        ))}
      </Card>
      {access === 'sign_in' ? (
        <SignInPanel why="Access goes with the wallet that pays, so sign in first." />
      ) : (
        <PaywallOffer />
      )}
      <T style={{ textAlign: 'center' }} variant="meta">
        It does not make a trade profitable.
      </T>
      <T variant="meta">
        Free: signals, evidence, lessons and paper trading. Solana charges a network fee in SOL to set your
        first paper capital. A restart after the kill switch costs 5 USDC.
      </T>
    </Screen>
  )
}
