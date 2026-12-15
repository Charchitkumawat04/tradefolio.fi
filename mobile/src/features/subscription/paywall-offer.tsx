// The parts of the paywall (PLAN_DIARY.md (e).1) and of a subscriber's view ((e).5) that depend on the payment, for the
// Engineering Lead's Diary tab and My plan (features/discipline/paywall.tsx) to drop in:
//   - usePriceText(): "12 USDC" from the backend's instructions, or null (then the "A payment in USDC buys…" wording);
//   - <EndedLine />: "Your 30 days ended on {until}. …", above the heading;
//   - <PaywallOffer />: the price block and the Pay button, or "Payments are unavailable right now.", or the price error;
//   - <EndingSoonLine />: three days before the end, at the top of the Diary tab;
//   - <PlanAccessRow />: Profile, under About; and <PlanAccessScreen />.
// The price, the token and the recipient are never typed into the app.

import { router } from 'expo-router'
import { Alert, View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import { TransactionRow } from '@/features/capital/ui'
import { ApiError } from '@/features/data/api'
import { utcDate } from '@/features/data/format'
import { color, space } from '@/theme/tokens'
import { Banner, Button, Divider, Notice, Row, Screen, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

import { PaymentStopped } from './instructions'
import {
  lastPaymentSignature,
  useEntitlement,
  useKeptRefusal,
  useNowSec,
  usePayInstructions,
  useSubscription,
} from './use-subscription'

/** The pay screen's route, for the paywall's button (features/discipline/paywall.tsx, the EL's) to open. */
export const PAY_ROUTE = '/play/pay'

/** QAS (T-PD-06): the amount is the backend's amount_display (checked against its amount), never typed in the app. */
export const payLine = (amountDisplay: string) =>
  `Pay ${amountDisplay} USDC for 30 days. Approve the USDC transfer in your Solana wallet. No automatic renewal.`
const DAY = 86_400

export function usePriceText(): string | null {
  const { signedIn } = useSignedIn()
  return usePayInstructions(signedIn).data?.priceText ?? null
}

/** (e).1, "The 30 days have ended": above the heading. */
export function EndedLine() {
  const s = useSubscription().data
  if (!s || s.active || s.until === null) return null
  return (
    <T tone={color.ink} variant="note">
      {`Your 30 days ended on ${utcDate(s.until)}. Your plan and diary are still on this phone and open again when you pay.`}
    </T>
  )
}

/** (e).1: the price block and the one button, for a signed-in non-subscriber. */
export function PaywallOffer() {
  const { signedIn } = useSignedIn()
  const subscription = useSubscription()
  const q = usePayInstructions(signedIn)
  if (!signedIn) return null
  if (subscription.data && !subscription.data.paymentsOpen) {
    return <Notice icon="info" title="Payments are unavailable right now." />
  }
  if (q.isLoading) {
    return (
      <View style={{ gap: space[2] }}>
        <Skeleton height={24} />
        <Skeleton height={40} />
        <Button disabled label="Pay" onPress={() => undefined} />
      </View>
    )
  }
  if (q.error instanceof ApiError && q.error.code === 'PAYMENTS_NOT_OPEN') {
    return <Notice icon="info" title="Payments are unavailable right now." />
  }
  if (q.error instanceof PaymentStopped) {
    return (
      <Banner
        body="The payment details from our server did not match what this app accepts, so nothing was built or sent. Try again later."
        kind="error"
        title="Payment stopped"
      />
    )
  }
  if (q.isError || !q.data) {
    return (
      <Banner
        action={<Button label="Try again" onPress={() => void q.refetch()} variant="text" />}
        body="Check your connection. Nothing was charged."
        kind="error"
        title="Could not load the price"
      />
    )
  }
  return (
    <View style={{ gap: space[3] }}>
      <T variant="body">{payLine(q.data.amountDisplay)}</T>
      <Button label={`Pay ${q.data.priceText}`} onPress={() => router.push(PAY_ROUTE)} />
    </View>
  )
}

/** (e).5: three days before the end, one line at the top of the Diary tab. No button, badge or notification. */
export function EndingSoonLine() {
  const e = useEntitlement()
  const now = useNowSec()
  if (!e || e === 'error' || !e.active || e.until === null || e.until - now > 3 * DAY || e.until <= now) return null
  return <T tone={color.ink2} variant="note">{`Access ends on ${utcDate(e.until)}. Nothing renews by itself.`}</T>
}

/** (e).5: Profile, under About. `onNotActive` opens the Diary tab (the EL's); without it, the pay screen. */
export function PlanAccessRow({ onNotActive }: { onNotActive?: () => void }) {
  const { signedIn } = useSignedIn()
  const e = useEntitlement()
  const kept = useKeptRefusal().view
  if (!signedIn) return null
  const active = e && e !== 'error' && e.active
  const end = active ? (e.until !== null ? `Until ${utcDate(e.until)}` : 'Active') : kept ? 'Payment not accepted' : 'Not active'
  return (
    <>
      <Divider />
      <Row
        end={end}
        icon="receipt"
        label="Plan and diary"
        onPress={() => (active || kept ? router.push('/profile/plan-access') : onNotActive ? onNotActive() : router.push(PAY_ROUTE))}
      />
    </>
  )
}

/** T-PD-10 F2: a refused payment kept on this phone, with its signature, until the user removes it on purpose. */
function KeptRefusal() {
  const kept = useKeptRefusal()
  if (!kept.view) return null
  const v = kept.view
  return (
    <View style={{ gap: space[2] }}>
      <T variant="bodyStrong">{v.title}</T>
      <T variant="body">{v.body}</T>
      <TransactionRow signature={v.signature} />
      <Button
        label="Remove from this phone"
        onPress={() =>
          Alert.alert('Remove this payment from this phone?', 'Copy the transaction signature first if you need it.', [
            { style: 'cancel', text: 'Keep it' },
            { onPress: kept.remove, style: 'destructive', text: 'Remove' },
          ])
        }
        variant="text"
      />
    </View>
  )
}

/** (e).5: "Plan and diary", for a subscriber; and (T-PD-10 F2) a refused payment kept on this phone. */
export function PlanAccessScreen() {
  const { session } = useSignedIn()
  const s = useSubscription().data
  const last = session ? lastPaymentSignature(session.address) : null
  if (!s?.active) {
    return (
      <Screen>
        <KeptRefusal />
        <T variant="body">Not active.</T>
      </Screen>
    )
  }
  return (
    <Screen>
      <KeptRefusal />
      <T variant="bodyStrong">{s.until !== null ? `Paid until ${utcDate(s.until)}.` : 'Active, with no end date.'}</T>
      <T tone={color.muted} variant="body">
        No automatic renewal. Nothing is taken from your wallet when it ends.
      </T>
      {last ? <TransactionRow signature={last} /> : null}
    </Screen>
  )
}
