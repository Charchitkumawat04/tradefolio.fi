import { router } from 'expo-router'
import { View, type ViewStyle } from 'react-native'

import type { SignalRecord } from '@/features/data/api'
import { assetName, utcDate, utcDay, utcTime } from '@/features/data/format'
import { useNow } from '@/features/data/hooks'
import type { SignalGroup } from '@/features/signals/group'
import { plainRuleName } from '@/features/signals/plain-names'
import {
  CARD_NOTICE,
  GRADE,
  gradeBadgeText,
  type EvidenceGrade,
  netRText,
  signalRowLabel,
  statusText,
} from '@/features/signals/signal-types'
import { isSwapEnabled, SWAP_DISABLED_NOTICE } from '@/features/swap/flags'
import { color, font, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { CoinMark } from '@/ui/coin'
import { Button, GradeLine, Icon } from '@/ui/primitives'
import { T } from '@/ui/text'

// The grade, once, as one line (SIMPLE_CHANGES.md §1.6 GradeLine): icon and words in ink, no pill. On a Discover row
// (`withKind`) an unqualified grade carries the noun, "Rule triggered · No edge after costs" (ADR 0003, T-A5-14 UX03).
export function GradeBadge({
  grade,
  withKind = false,
  style,
}: {
  grade: EvidenceGrade
  /** Kept for old call sites; the grade line has one size. */
  size?: 'small' | 'large'
  withKind?: boolean
  style?: ViewStyle
}) {
  return <GradeLine icon={GRADE[grade].icon} style={style} text={gradeBadgeText(grade, withKind)} />
}

export function pctLevel(fraction: number, sign: '+' | '−') {
  return `${sign}${(fraction * 100).toFixed(1)}%`
}

// `nowSec` is the screen's clock (useNow); without one the line reads the app clock itself, the same source eligibility uses.
export function StatusLine({ signal, nowSec }: { signal: SignalRecord; nowSec?: number }) {
  const ownNow = useNow(30_000)
  const net = signal.status === 'RESOLVED' ? netRText(signal.net_r) : null
  const open = signal.status !== 'RESOLVED'
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
      <Icon name={open ? 'clock' : 'flag'} size={13} tone={color.muted} />
      <T style={{ flex: 1 }} tone={color.ink} variant="meta">
        {`${statusText(signal, nowSec ?? ownNow)}${net ? ` · ${net}` : ''}`}
      </T>
    </View>
  )
}

/** "13 Dec, 06:00 UTC"; with the year on the evidence screen, "12 Dec 2026, 15:00 UTC". */
export function triggerWhen(ts: number, withYear = false) {
  return `${withYear ? utcDate(ts) : utcDay(ts)}, ${utcTime(ts)}`
}

/** Line 1 of a signal: coin logo 20 dp, the ticker in `meta` 600 `ink`, then the date and time in `meta`. */
export function SignalMeta({ base, ts, withYear = false }: { base: string; ts: number; withYear?: boolean }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
      <CoinMark asset={base} size={20} />
      <T style={{ fontFamily: font.sansSemibold }} tone={color.ink} variant="meta">
        {base}
      </T>
      <T variant="meta">{triggerWhen(ts, withYear)}</T>
    </View>
  )
}

// A signal on Discover, as a full-width card (T-PD-23; the four lines are those of SIMPLE_CHANGES.md §2.1). At the top
// the small label: coin, ticker and time. Lower, what the rule saw, in bold. Under it the grade and the short notice.
// The whole card opens the signal. Direction, result, outcome bar, sample and plan count are on the evidence screen.
export function SignalRow({ group }: { group: SignalGroup }) {
  const grade = group.grade
  const base = group.market_id.split('-')[0] ?? ''
  const trig = group.trigger_close_ts
  const first = group.variants[0]!
  const rule = plainRuleName(first)
  const a11y = signalRowLabel({ asset: assetName(base), grade, rule, when: triggerWhen(trig) })

  return (
    <Card
      accessibilityHint="Opens the evidence for this signal"
      accessibilityLabel={a11y}
      gap={0}
      onPress={() => router.push({ params: { id: first.id }, pathname: '/discover/signal/[id]' })}
    >
      <SignalMeta base={base} ts={trig} />
      <T style={{ marginTop: space[4] }} variant="claim">
        {rule}
      </T>
      <GradeBadge grade={grade} style={{ marginTop: space[1] }} withKind />
      {group.gradesDiffer ? (
        <T variant="meta">The two plans have different grades; this shows the more cautious one.</T>
      ) : null}
      {isSwapEnabled() ? <SwapEntry base={base} signalId={first.id} /> : null}
      <T style={{ marginTop: 6 }} variant="notice">
        {CARD_NOTICE}
      </T>
    </Card>
  )
}

// Swap entry (ADR 0004): SOL ↔ USDC only in P0. Opens the review screen; never trades from the card.
// Kill switch (T-A5-05): while EXPO_PUBLIC_SWAP_ENABLED is not "true", there is no swap CTA, only the notice.
export function SwapEntry({ base, signalId, market }: { base: string; signalId?: string; market?: string }) {
  if (!isSwapEnabled()) {
    return (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
        <Icon name="arrow-down-up" size={13} tone={color.muted} />
        <T variant="meta">{SWAP_DISABLED_NOTICE}</T>
      </View>
    )
  }
  if (base !== 'SOL') {
    return (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
        <Icon name="arrow-down-up" size={13} tone={color.muted} />
        <T variant="meta">{`${base} swaps via wrapped tokens on Solana · planned`}</T>
      </View>
    )
  }
  return (
    <Button
      accessibilityHint="Opens the swap review. Nothing is traded until you approve in your wallet."
      icon="arrow-down-up"
      label="Swap SOL ↔ USDC"
      onPress={() =>
        router.push({
          params: { market: market ?? 'SOL-USD-1H', ...(signalId ? { signal: signalId } : {}) },
          pathname: '/discover/swap',
        })
      }
      variant="secondary"
    />
  )
}
