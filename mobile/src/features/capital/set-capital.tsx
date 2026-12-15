// The way from a paper order to the commitment (PLAN_DIARY.md (f).1): a wallet without committed paper capital sees the
// Secondary button "Set my paper capital", which opens Play, Paper portfolio, where the commitment screen is. Used when
// the backend answers an order with 409 CAPITAL_NOT_COMMITTED, and by the order card for a wallet known to be uncommitted.

import { router } from 'expo-router'

import { Button, Notice } from '@/ui/primitives'

import { useCapital } from './use-capital'

export function openCapitalCommitment() {
  router.push({ params: { view: 'portfolio' }, pathname: '/play' })
}

export function SetCapitalButton() {
  return <Button label="Set my paper capital" onPress={openCapitalCommitment} variant="secondary" />
}

/** After a 409 CAPITAL_NOT_COMMITTED: nothing was ordered; the button opens the commitment. */
export function SetCapitalNotice() {
  return (
    <Notice
      action={<SetCapitalButton />}
      body="Choose your paper capital once before your first paper order. Nothing was ordered."
      icon="circle-alert"
      title="Order not placed"
      tone="warning"
    />
  )
}

/** For the order card (EL wires it): true when the signed-in wallet is known to have no committed capital. */
export function useNeedsCapital(): boolean {
  const c = useCapital().data
  return c !== undefined && !c.committed
}
