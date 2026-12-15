import { PayScreen } from '@/features/subscription/pay-screen'

// T-PD-04: the 12 USDC payment. PLAN_DIARY.md places it at diary/pay; the Diary tab is the Engineering Lead's
// (T-PD-01), so it lives on the Play stack until they move it (see docs/handoffs/T-PD-04.md).
export default function Pay() {
  return <PayScreen />
}
