import { router } from 'expo-router'
import { View } from 'react-native'

import { useActiveSession } from '@/features/auth/active-session'
import { plainApiError } from '@/features/data/error-text'
import { OrderRefusal, type FlowResult } from '@/features/paper/order-flow'
import { orderStatusLine } from '@/features/paper/paper-format'
import { useCheckOrder, useCooldownSeconds, usePendingOrder } from '@/features/paper/use-paper'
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
              variant="light"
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
    // 'unknown' and 'blocked' are shown by <PendingOrderNotice>, which has the Check order button.
    default:
      return null
  }
}

/**
 * An order whose answer was lost. It stays here, across screens and restarts, until the server has said what happened.
 * "Check order" asks the server about exactly that order; nothing is sent twice.
 */
export function PendingOrderNotice() {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  const pending = usePendingOrder(wallet)
  const check = useCheckOrder()
  const waiting = useCooldownSeconds(wallet)

  if (!pending) return check.data ? <OrderResultNotice result={check.data} /> : null
  return (
    <View style={{ gap: 10 }}>
      <Notice
        action={
          <Button
            disabled={waiting > 0}
            icon="refresh-cw"
            label={waiting > 0 ? `Check order · ${waiting}s` : 'Check order'}
            loading={check.isPending}
            onPress={() => check.mutate()}
            variant="light"
          />
        }
        body={`${pending.intent}. We could not confirm whether this order was placed, so it may exist. Check it before placing another; checking never sends it twice.`}
        icon="clock"
        title="An order is waiting to be confirmed"
        tone="warning"
      />
      {check.data && check.data.kind !== 'placed' ? <OrderResultNotice result={check.data} /> : null}
    </View>
  )
}
