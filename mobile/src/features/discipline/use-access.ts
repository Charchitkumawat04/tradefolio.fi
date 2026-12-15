import { useCallback } from 'react'

import { useSignedIn } from '@/features/auth/sign-in-panel'

import { diaryAccess, type DiaryAccess, paywallOn, sendAccess } from './access'
import { useEntitlement, useEntitlementAtTap } from './seams'
import type { SendAccess } from './send-guard'
import { useNowSec } from './use-discipline'

/** Read once: the build's flag (criterion 12). Off by default. */
export const PAYWALL = paywallOn(process.env.EXPO_PUBLIC_DIARY_PAYWALL)

/** Whether the plan, the check and the diary are open to this user now. */
export function useDiaryAccess(): DiaryAccess {
  const { signedIn } = useSignedIn()
  const entitlement = useEntitlement()
  const nowSec = useNowSec()
  return diaryAccess({ entitlement, nowSec, paywall: PAYWALL, signedIn })
}

/** T-PD-08 A5: how an order from the card goes out now, and a function that reads it again from the backend. */
export function useSendAccess(): {
  now: SendAccess
  atTap: () => Promise<SendAccess>
  retry: () => void
  /** Stable: reads the entitlement again (on focus, T-PD-08 A7). Nothing to read with the paywall off. */
  refresh: () => void
} {
  const { signedIn } = useSignedIn()
  const entitlement = useEntitlement()
  const nowSec = useNowSec()
  const fetchNow = useEntitlementAtTap()
  const atTap = async () =>
    PAYWALL
      ? sendAccess({ entitlement: await fetchNow(), nowSec: Math.floor(Date.now() / 1000), paywall: PAYWALL, signedIn })
      : sendAccess({ entitlement: undefined, nowSec, paywall: false, signedIn })
  const refresh = useCallback(() => {
    if (PAYWALL) void fetchNow()
  }, [fetchNow])
  return {
    atTap,
    now: sendAccess({ entitlement, nowSec, paywall: PAYWALL, signedIn }),
    refresh,
    retry: () => void fetchNow(),
  }
}
