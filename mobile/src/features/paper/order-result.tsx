import { router } from 'expo-router'
import { Alert, View } from 'react-native'

import { useActiveSession } from '@/features/auth/active-session'
import { isCapitalNotCommitted } from '@/features/capital/capital-api'
import { SetCapitalNotice } from '@/features/capital/set-capital'
import { plainApiError } from '@/features/data/error-text'
import { isReceiptMiss, OrderRefusal, type FlowResult } from '@/features/paper/order-flow'
import { orderStatusLine } from '@/features/paper/paper-format'
import {
  retryPendingRead,
  useCheckOrder,
  useCooldownSeconds,
  usePendingOrder,
  usePendingReadFailed,
  useStopTracking,
} from '@/features/paper/use-paper'
import { Button, Notice } from '@/ui/primitives'

const PLACED_TITLE = {
  CANCELLED: 'Paper order was cancelled',
  CLOSED: 'Paper order is already closed',
  OPEN: 'Paper order is open',
  PENDING: 'Paper order placed',
} as const

/** What the server said, in words. The status shown is the returned one, never an assumed "pending". */
export function OrderResultNotice({ result }: { result: FlowResult | undefined }) {
  if (!result) return null
  switch (result.kind) {
    case 'placed':
      return (
        <Notice
          action={
            <Button
              label="See it in Play"
              onPress={() => router.push({ params: { view: 'portfolio' }, pathname: '/play' })}
              variant="secondary"
            />
          }
          body={
            result.order.status === 'PENDING'
              ? 'It is pending until the next hourly open. You can cancel it in Play before then.'
              : orderStatusLine(result.order)
          }
          icon="circle-check"
          title={PLACED_TITLE[result.order.status]}
        />
      )
    case 'not_placed':
      // 409 CAPITAL_NOT_COMMITTED (T-PD-03): the wallet has no committed paper capital yet. Lead to the commitment.
      if (isCapitalNotCommitted(result.error)) return <SetCapitalNotice />
      return (
        <Notice
          body={result.error instanceof OrderRefusal ? result.error.message : plainApiError(result.error)}
          icon="circle-alert"
          title="Order not placed"
          tone="warning"
        />
      )
    case 'cooling':
      return (
        <Notice
          body={`Too many requests. Try again in ${result.seconds} seconds.`}
          icon="clock"
          title="Please wait"
          tone="warning"
        />
      )
    case 'none':
      return <Notice body="There is no unconfirmed order to check." icon="info" title="Nothing to check" />
    case 'aborted':
      return (
        <Notice
          body="Your wallet or sign-in changed, so nothing was sent. Any saved order stays with the wallet that made it; connect that wallet to check it."
          icon="info"
          title="Nothing was sent"
          tone="warning"
        />
      )
    case 'storage_error':
      return (
        <Notice
          body={
            result.during === 'place'
              ? 'Saved orders could not be read or written on this device, so no order was sent. Try again; if it keeps happening, restart the app.'
              : 'The saved order could not be read from this device, so nothing was sent. Try again; if it keeps happening, restart the app.'
          }
          icon="circle-alert"
          title="Could not use secure storage"
          tone="warning"
        />
      )
    // 'unknown' and 'blocked' are shown by <PendingOrderNotice>, which has the Check order button.
    default:
      return null
  }
}

/** The confirm before "Stop tracking" drops the only key that can reconcile an unconfirmed order. Honest, not reassuring. */
function confirmStopTracking(onConfirm: () => void) {
  Alert.alert('Stop tracking this order?', 'If it reached the server it may still appear in your paper portfolio.', [
    { style: 'cancel', text: 'Keep tracking' },
    { onPress: onConfirm, style: 'destructive', text: 'Stop tracking' },
  ])
}

/**
 * An order whose answer was lost. It stays here, across screens and restarts, until the server has answered with the
 * order or the user explicitly stops tracking it. "Check order" only looks the order up by its key; nothing is sent twice,
 * and a "no order found yet" is not proof that nothing was placed.
 */
export function PendingOrderNotice() {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  const pending = usePendingOrder(wallet)
  const readFailed = usePendingReadFailed(wallet)
  const check = useCheckOrder()
  const stop = useStopTracking()
  const waiting = useCooldownSeconds(wallet)

  if (readFailed && wallet) {
    // Fail closed: a saved order might exist, so no new order is allowed until storage can be read.
    return (
      <Notice
        action={<Button icon="refresh-cw" label="Try again" onPress={() => retryPendingRead(wallet)} variant="secondary" />}
        body="Saved orders could not be read from this device, so new orders are paused. This protects an order that may already exist."
        icon="circle-alert"
        title="Could not read saved orders"
        tone="warning"
      />
    )
  }
  if (!pending) return check.data ? <OrderResultNotice result={check.data} /> : null
  return (
    <View style={{ gap: 10 }}>
      <Notice
        action={
          <View style={{ gap: 8 }}>
            <Button
              disabled={waiting > 0}
              icon="refresh-cw"
              label={waiting > 0 ? `Check order · ${waiting}s` : 'Check order'}
              loading={check.isPending}
              onPress={() => check.mutate()}
              variant="secondary"
            />
            <Button
              disabled={check.isPending || stop.isPending}
              label="Stop tracking"
              onPress={() => confirmStopTracking(() => stop.mutate(pending.key))}
              variant="text"
            />
          </View>
        }
        body={`${pending.intent}. We could not confirm whether this order was placed, so it may exist. Check it before placing another; checking only looks it up and never sends it again.`}
        icon="clock"
        title="An order is waiting to be confirmed"
        tone="warning"
      />
      {check.data?.kind === 'unknown' ? (
        <Notice
          body={
            isReceiptMiss(check.data.error)
              ? // A miss is not proof the order was never placed: it may still be committing. Never say "not placed".
                'No order found yet. Check again in a moment. The order is still saved, and checking only looks it up, so nothing was sent again.'
              : `${plainApiError(check.data.error)} The order is still not confirmed and is still saved. Checking only looks it up, so nothing was sent again; check again in a moment.`
          }
          icon="clock"
          title={isReceiptMiss(check.data.error) ? 'No order found yet' : 'Still not confirmed'}
          tone="warning"
        />
      ) : null}
      {stop.data === 'storage_error' || stop.isError ? (
        <Notice
          body="The saved order could not be read or removed on this device, so it is still being tracked. Try again; if it keeps happening, restart the app."
          icon="circle-alert"
          title="Could not stop tracking"
          tone="warning"
        />
      ) : null}
      {check.data && check.data.kind !== 'placed' ? <OrderResultNotice result={check.data} /> : null}
    </View>
  )
}
