import { View } from 'react-native'

import { SignInPanel } from '@/features/auth/sign-in-panel'
import { color, space } from '@/theme/tokens'
import { AppBar, Icon, type IconName, Notice, Screen, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

import type { DiaryAccess } from './access'

// What a non-subscriber sees in place of the Diary tab and My plan when EXPO_PUBLIC_DIARY_PAYWALL is on
// (PLAN_DIARY.md (e).1). The price, the pay screen and the payment are T-PD-04's (features/subscription): until it
// provides them this shows the "price not known" wording and "Payment is not open yet" instead of a pay button.

const LINES: { icon: IconName; title: string; body: string }[] = [
  { body: 'Your size, stop, daily limit, hours and rules, written once.', icon: 'notebook-pen', title: 'My plan' },
  {
    body: 'Every paper order is checked against it. Two limits cannot be overridden.',
    icon: 'circle-check',
    title: 'The check',
  },
  {
    body: 'Each trade labelled twice: did you follow the plan, and what was the result.',
    icon: 'receipt',
    title: 'The diary',
  },
]

export function DiaryLocked({ access, tabRoot }: { access: Exclude<DiaryAccess, 'open'>; tabRoot?: boolean }) {
  return (
    <Screen gap={space[4]} header={tabRoot ? <AppBar title="Diary" /> : undefined}>
      {access === 'checking' ? (
        <View style={{ gap: space[3] }}>
          <Skeleton height={28} />
          <Skeleton height={72} />
        </View>
      ) : (
        <>
          <T accessibilityRole="header" variant="lead">
            A plan you are held to
          </T>
          <T variant="body">
            A payment in USDC buys 30 days of your trading plan, a check before every paper trade, and a diary that
            judges each trade by whether you followed the plan.
          </T>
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
          {access === 'sign_in' ? (
            <>
              <T tone={color.ink2} variant="note">
                Access goes with the wallet that pays, so sign in first.
              </T>
              <SignInPanel why="Access goes with the wallet that pays, so sign in first." />
            </>
          ) : (
            <Notice
              body="You cannot pay in this build, and nothing here takes money."
              icon="info"
              title="Payment is not open yet"
            />
          )}
          <T style={{ textAlign: 'center' }} variant="meta">
            It does not make a trade profitable. It shows whether you kept your own plan.
          </T>
          <T variant="meta">
            Free, with or without this: signals and their evidence, history challenges and paper trading.
          </T>
        </>
      )}
    </Screen>
  )
}
