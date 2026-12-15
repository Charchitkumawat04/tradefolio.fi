// The kill switch (PLAN_DIARY.md (j).1 to (j).3; T-PD-04 criterion 2a). The only way to restart. Nothing ends at the
// tap on this screen: it opens the commitment for the next journey, and the journey ends only when the wallet has
// approved the new note, Solana has made it final and the backend has recorded it.

import { router, Stack } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSignedIn } from '@/features/auth/sign-in-panel'
import { utcDate } from '@/features/data/format'
import { forJourney, processScore } from '@/features/discipline/diary'
import { useDiscipline } from '@/features/discipline/store'
import { usePendingOrder, usePortfolio } from '@/features/paper/use-paper'
import { color, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Banner, Button, PinnedFooter, Row, Screen, Section, SectionHead, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

import { formatUsd } from './amount'
import { CommittedPanel } from './capital-gate'
import { killSwitchConsent } from './commit-copy'
import { CommitForm } from './commit-screen'
import { CheckRow, KeyValue } from './ui'
import { useCapital, useCapitalFlow } from './use-capital'

/** (j).1: Profile, between "About" and "This device". Shows only when signed in with capital committed. */
export function PaperJourneySection() {
  const capital = useCapital().data
  if (!capital?.committed || capital.journey === null) return null
  const since = capital.committedTs !== null && !capital.legacy ? `, since ${utcDate(capital.committedTs)}` : ''
  return (
    <>
      <SectionHead title="Paper journey" />
      <Section style={{ gap: 0, paddingVertical: 6 }}>
        <KeyValue k="Journey" v={`${capital.journey}${since}`} />
        <Row icon="power" label="Kill switch" onPress={() => router.push('/profile/kill-switch')} />
      </Section>
    </>
  )
}

/** (j).2: the explanation and the explicit confirmation. */
export function KillSwitchScreen() {
  const { session } = useSignedIn()
  const capital = useCapital()
  const portfolio = usePortfolio()
  const pendingOrder = usePendingOrder(session?.address)
  const [understood, setUnderstood] = useState(false)
  const discipline = useDiscipline()

  if (capital.isLoading || portfolio.isLoading) {
    return (
      <Screen>
        <Skeleton height={28} />
        <Skeleton height={160} />
      </Screen>
    )
  }
  const c = capital.data
  const p = portfolio.data
  if (!c || !p || !c.committed || c.journey === null) {
    return (
      <Screen>
        <Banner
          action={
            <Button
              label="Try again"
              onPress={() => {
                void capital.refetch()
                void portfolio.refetch()
              }}
              variant="text"
            />
          }
          body="Check your connection. Nothing was changed."
          kind="error"
          title="Could not read your paper account"
        />
      </Screen>
    )
  }
  const n = c.journey
  const started = `${formatUsd(c.amountMicroUsd ?? p.starting_cash_micro_usd)}${c.committedTs !== null && !c.legacy ? `, ${utcDate(c.committedTs)}` : ''}`
  const closed = p.orders.filter((o) => o.status === 'CLOSED').length
  const followed = processScore(forJourney(discipline.diary, n))
  const orderWaiting = pendingOrder !== null && pendingOrder !== undefined

  return (
    <Screen>
      <View style={{ gap: space[2] }}>
        <T accessibilityRole="header" variant="lead">
          {`End journey ${n} and start again`}
        </T>
        <T tone={color.muted} variant="body">
          {`This is the only way to restart. It hides nothing: journey ${n} stays on the record, and the next one is numbered ${n + 1}.`}
        </T>
      </View>

      {/* T-PD-25: each part is a card with its heading inside; the wording and the order are unchanged. */}
      <Card gap={space[1]}>
        <SectionHead title={`Journey ${n} so far`} />
        <KeyValue k="Started from" v={started} />
        <KeyValue k="Equity now" v={formatUsd(p.equity_micro_usd)} />
        <KeyValue k="Closed trades" v={String(closed)} />
        {/* From the diary on this phone (T-PD-01); left out when this journey has no closed trade with a plan here. */}
        {followed.closed > 0 ? (
          <KeyValue k="Followed the plan" v={`${followed.followed} of ${followed.closed}`} />
        ) : null}
      </Card>

      <Card gap={space[3]}>
        <SectionHead title="What happens" />
        {[
          // T-PD-13: a restart costs 5 USDC, paid in the same transaction; the first journey was free.
          'You choose a new paper capital and approve a real Solana transaction. It pays the 5 USDC restart fee to tradefolio.fi and records your wallet address, journey number and virtual capital publicly. It costs a network fee in SOL.',
          `Once it is verified, pending and open paper orders are cancelled and journey ${n} ends.`,
          `Journey ${n}'s results are kept. You can read them, not change them.`,
          `Journey ${n + 1} starts, with its capital fixed. Its number shows on your portfolio and your diary.`,
        ].map((line, i) => (
          <View key={line} style={{ flexDirection: 'row', gap: space[3] }}>
            <T style={{ width: 16 }} variant="bodyStrong">
              {String(i + 1)}
            </T>
            <T style={{ flex: 1 }} variant="body">
              {line}
            </T>
          </View>
        ))}
      </Card>

      <Card>
        <SectionHead title="What does not change" />
        <T tone={color.ink2} variant="note">
          Your plan, your access to the plan and diary, and today&apos;s trade count. A new journey does not give you more
          trades today.
        </T>
      </Card>

      {/* T-PD-13: the fee, before the button. Its recipient is shown in full detail on the next screen, with the note. */}
      <Card gap={space[1]}>
        <KeyValue k="Restart fee" v="5 USDC, to tradefolio.fi" />
        <KeyValue k="Network fee" v="Solana's own small fee, paid in SOL from your wallet" />
        <T variant="meta">One payment per restart. Your first journey was free.</T>
      </Card>

      <T variant="meta">{`Journey ${n} keeps running until the new note is confirmed on Solana. If you cancel in your wallet, nothing changes.`}</T>

      {orderWaiting ? (
        <Banner body="Check it in Play first. Then come back." kind="warning" title="An order is waiting to be confirmed" />
      ) : null}
      <Card>
        <CheckRow
          checked={understood}
          disabled={orderWaiting}
          label={killSwitchConsent(n)}
          onChange={setUnderstood}
        />
      </Card>
      {/* Pinned above the tab bar, as "Save plan" is; the consent row above stays in the scroll. */}
      <PinnedFooter>
        <Button
          disabled={!understood || orderWaiting}
          label={`End journey ${n}`}
          onPress={() => {
            setUnderstood(false)
            router.push('/play/journey-commit')
          }}
          variant="destructive"
        />
        {/* On glass, text is ink (ui/glass.tsx). */}
        <T style={{ textAlign: 'center' }} tone={color.ink} variant="meta">{`Next: choose the capital for journey ${n + 1}.`}</T>
      </PinnedFooter>
    </Screen>
  )
}

/** (j).3: the commitment for the next journey, as a stack screen headed "Journey {n+1}". */
export function JourneyCommitScreen() {
  const capital = useCapital()
  const flow = useCapitalFlow()
  // While a kill switch note is on its way, the journey it ends is the record's, not a re-read of the account.
  const ends = flow.pending?.capital?.endsJourney ?? (flow.result ? null : (capital.data?.journey ?? null))
  const title = ends !== null ? `Journey ${ends + 1}` : 'Paper journey'

  if (flow.status === 'done' && flow.result) {
    const r = flow.result
    return (
      <Screen>
        <Stack.Screen options={{ title: `Journey ${r.journey ?? ''}` }} />
        <CommittedPanel
          endsJourney={r.journey !== null && r.journey > 1 ? r.journey - 1 : null}
          onDone={flow.forget}
          result={r}
        />
        <Button
          label="Open my paper portfolio"
          onPress={() => {
            flow.forget()
            router.dismissAll()
            router.push({ params: { view: 'portfolio' }, pathname: '/play' })
          }}
          variant="secondary"
        />
      </Screen>
    )
  }
  if (!capital.data || ends === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        {capital.isLoading ? (
          <Skeleton height={160} />
        ) : (
          <Banner
            action={<Button label="Try again" onPress={() => void capital.refetch()} variant="text" />}
            body="Check your connection. Nothing was changed."
            kind="error"
            title="Could not read your paper account"
          />
        )}
      </Screen>
    )
  }
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <CommitForm capital={capital.data} endsJourney={ends} />
    </Screen>
  )
}
