import { Redirect } from 'expo-router'

import { PAYWALL } from '@/features/discipline/use-access'
import { PayScreen } from '@/features/subscription/pay-screen'

// T-PD-04: the 12 USDC payment. PLAN_DIARY.md places it at diary/pay; the Diary tab is the Engineering Lead's
// (T-PD-01), so it lives on the Play stack until they move it (see docs/handoffs/T-PD-04.md).
// T-PD-10 (EL): with EXPO_PUBLIC_DIARY_PAYWALL off there is no route here, a link included.
export default function Pay() {
  if (!PAYWALL) return <Redirect href="/play" />
  return <PayScreen />
}
