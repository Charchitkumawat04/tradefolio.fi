// Play, Paper portfolio, signed in (PLAN_DIARY.md (f).1): a wallet with no committed capital sees the commitment screen
// in place of the portfolio until it is done. Accounts from before commitments are committed (legacy journey 1) and
// never see it. If the capital cannot be read (for example a backend without the endpoint), the portfolio shows as
// before: the backend's own 409 CAPITAL_NOT_COMMITTED then leads here from the order card.

import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import { utcDate } from '@/features/data/format'
import { radius, space } from '@/theme/tokens'
import { Button, Note, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

import { formatUsd } from './amount'
import type { CapitalState } from './capital-api'
import { CommitForm } from './commit-screen'
import { useCapital, useCapitalFlow } from './use-capital'

export function CapitalGate({ children }: { children: ReactNode }) {
  const { signedIn } = useSignedIn()
  const capital = useCapital()
  const flow = useCapitalFlow()
  if (!signedIn) return <>{children}</>

  if (flow.status === 'done' && flow.result) {
    return (
      <View style={{ gap: 14 }}>
        <CommittedPanel endsJourney={flow.result.journey !== null && flow.result.journey > 1 ? flow.result.journey - 1 : null} onDone={flow.forget} result={flow.result} />
        {children}
      </View>
    )
  }
  if (capital.isLoading) {
    return (
      <View style={{ gap: 14 }}>
        <Skeleton height={150} style={{ borderRadius: radius.lg }} />
      </View>
    )
  }
  // A first-commitment note still on its way also keeps the form (and its state 8) on screen.
  const firstPending = flow.pending?.capital && flow.pending.capital.endsJourney === null
  if (capital.data && (!capital.data.committed || firstPending)) {
    return <CommitForm capital={capital.data} endsJourney={null} />
  }
  return <>{children}</>
}

/** State 10 ((f).3) and its kill switch variant ((j).3), shown once at the top of the portfolio. */
export function CommittedPanel({ result, endsJourney, onDone }: { result: CapitalState; endsJourney: number | null; onDone: () => void }) {
  const amount = result.amountMicroUsd !== null ? formatUsd(result.amountMicroUsd) : ''
  const date = result.committedTs !== null ? utcDate(result.committedTs) : ''
  return (
    <Note
      action={
        <Button
          icon="compass"
          label="Browse signals"
          onPress={() => {
            onDone()
            router.push('/discover')
          }}
        />
      }
      title={`Journey ${result.journey ?? 1} started`}
    >
      <T variant="body">
        {endsJourney === null
          ? `${amount}, committed on ${date}. It cannot be changed or reset.`
          : `${amount}, committed on ${date}. Journey ${endsJourney} is in your history.`}
      </T>
    </Note>
  )
}

/** (f).4 and (j).4: "Journey {n} started from $1,000.00, committed on Solana on 15 Dec 2026." under the portfolio's line. */
export function JourneyStartLine() {
  const capital = useCapital().data
  if (!capital?.committed || capital.amountMicroUsd === null) return null
  const n = capital.journey ?? 1
  const text =
    capital.legacy || capital.committedTs === null
      ? `Journey ${n} started from ${formatUsd(capital.amountMicroUsd)}.`
      : `Journey ${n} started from ${formatUsd(capital.amountMicroUsd)}, committed on Solana on ${utcDate(capital.committedTs)}.`
  return <T variant="meta">{text}</T>
}

/** (j).4: the label above the equity, "Journey {n} · virtual equity". */
export function useEquityLabel(): string {
  const capital = useCapital().data
  return capital?.journey ? `Journey ${capital.journey} · virtual equity` : 'Virtual equity'
}

/** (f).4: in place of "Reset portfolio". */
export function KillSwitchHint() {
  return (
    <View style={{ gap: space[1] }}>
      <T variant="meta">
        To start over, use the kill switch in Profile. Once verified, it cancels pending and open paper orders, keeps
        this journey&apos;s results and starts the next numbered journey.
      </T>
    </View>
  )
}
