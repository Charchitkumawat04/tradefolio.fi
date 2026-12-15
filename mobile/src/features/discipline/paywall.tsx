import { View } from 'react-native'

import { SignInPanel } from '@/features/auth/sign-in-panel'
import { color, space } from '@/theme/tokens'
import { AppBar, Icon, type IconName, Notice, Screen, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

import type { DiaryAccess } from './access'

// What a non-subscriber sees in place of the Diary tab and My plan when EXPO_PUBLIC_DIARY_PAYWALL is on
// (PLAN_DIARY.md (e).1, wording T-PD-07 with QAS's corrections). The amount comes from the backend's payment terms,
// never from the app; the pay screen and the payment are T-PD-04's (features/subscription).

/** The backend's payment terms as the paywall needs them. Until they are known, payment counts as closed. */
export type PaymentState = { status: 'open'; amountDisplay: string } | { status: 'closed' }

const LINES: { icon: IconName; title: string; body: string }[] = [
  { body: 'Your size, stop, daily limit, hours and rules, written once.', icon: 'notebook-pen', title: 'My plan' },
  { body: 'Before each paper order. Two limits cannot be overridden.', icon: 'circle-check', title: 'The check' },
  {
    body: 'Separates following the plan from the trade’s result. Trades without a plan aren’t graded.',
    icon: 'receipt',
    title: 'The diary',
  },
]

export function DiaryLocked({
  access,
  tabRoot,
  payment = { status: 'closed' },
}: {
  access: Exclude<DiaryAccess, 'open'>
  tabRoot?: boolean
  payment?: PaymentState
}) {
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
            With an active subscription and a saved plan, the app checks paper orders against your plan.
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
            <SignInPanel why="Access goes with the wallet that pays, so sign in first." />
          ) : payment.status === 'open' ? (
            <T variant="body">
              {`Pay ${payment.amountDisplay} for 30 days. Approve the USDC transfer in your Solana wallet. No automatic renewal.`}
            </T>
          ) : (
            <Notice icon="info" title="Payments are unavailable right now." />
          )}
          <T style={{ textAlign: 'center' }} variant="meta">
            It does not make a trade profitable. It shows whether you kept your own plan.
          </T>
          <T variant="meta">
            Signals, evidence and history challenges are free. Paper trading needs no subscription. Solana charges a
            network fee in SOL to set or restart paper capital.
          </T>
        </>
      )}
    </Screen>
  )
}
