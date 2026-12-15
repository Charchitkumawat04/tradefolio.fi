import { useSignedIn } from '@/features/auth/sign-in-panel'

import { diaryAccess, type DiaryAccess, paywallOn } from './access'
import { useEntitlement } from './seams'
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
