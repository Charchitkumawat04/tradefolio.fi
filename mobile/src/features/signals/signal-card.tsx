import { router } from 'expo-router'
import { View } from 'react-native'

import type { SetupCard, SignalRecord } from '@/features/data/api'
import { assetName, utcShort, utcTime } from '@/features/data/format'
import { findSetup, useNow } from '@/features/data/hooks'
import { OutcomeBar } from '@/features/discover/setup-feed'
import { monthYear } from '@/features/charts/tv/overlays'
import type { SignalGroup } from '@/features/signals/group'
import { plainRuleName } from '@/features/signals/plain-names'
import {
  CARD_NOTICE,
  datedOutcomes,
  GRADE,
  gradeBadgeText,
  type EvidenceGrade,
  netRText,
  shortSampleLine,
  signalCardLabel,
  statusText,
} from '@/features/signals/signal-types'
import { isSwapEnabled, SWAP_DISABLED_NOTICE } from '@/features/swap/flags'
import { color, radius } from '@/theme/tokens'
import { AssetMark } from '@/ui/coin'
import { Button, Icon, PressableCard } from '@/ui/primitives'
import { T } from '@/ui/text'

// The grade, once. On the feed card (`withKind`) an unqualified grade carries the noun, "Rule triggered · No edge after
// costs" (ADR 0003, T-A5-14 UX03). The detail screen has the noun in its headline, so its badge is the grade alone.
export function GradeBadge({
  grade,
  size = 'small',
  withKind = false,
}: {
  grade: EvidenceGrade
  size?: 'small' | 'large'
  withKind?: boolean
}) {
  const g = GRADE[grade]
  const text = gradeBadgeText(grade, withKind)
  return (
    <View
      accessibilityLabel={`Evidence grade: ${text}`}
      accessible
      style={{
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: g.bg,
        borderColor: 'rgba(11,42,34,0.06)',
        borderRadius: radius.pill,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 5,
        paddingHorizontal: size === 'large' ? 12 : 9,
        paddingVertical: size === 'large' ? 6 : 4,
      }}
    >
      <Icon name={g.icon} size={size === 'large' ? 15 : 13} tone={g.fg} />
      <T style={size === 'large' ? { fontSize: 14 } : { fontSize: 12 }} tone={g.fg} variant="small">
        {text}
      </T>
    </View>
  )
}

export function pctLevel(fraction: number, sign: '+' | '−') {
  return `${sign}${(fraction * 100).toFixed(1)}%`
}

/** "Apr 2020 – Jun 2025", or null when the setup feed has not told us the period. */
export function periodText(setup: SetupCard | undefined): string | null {
  const p = setup?.outcome_period
  return p ? `${monthYear(p.from_ts)} – ${monthYear(p.to_ts)}` : null
}

// `nowSec` is the screen's clock (useNow); without one the line reads the app clock itself, the same source eligibility uses.
export function StatusLine({ signal, nowSec }: { signal: SignalRecord; nowSec?: number }) {
  const ownNow = useNow(30_000)
  const net = signal.status === 'RESOLVED' ? netRText(signal.net_r) : null
  const open = signal.status !== 'RESOLVED'
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
      <Icon name={open ? 'clock' : 'flag'} size={13} tone={color.inkMuted} />
      <T style={{ flex: 1 }} tone={color.ink} variant="small">
        {`${statusText(signal, nowSec ?? ownNow)}${net ? ` · ${net}` : ''}`}
      </T>
    </View>
  )
}

// Compact feed card (T-A5-12 item 8): who, what rule in plain words, the grade, one outcome bar for plan 1 and a link to
// the details. The per-plan grids, both plans' bars and the market context live on the detail screen only.
export function SignalCard({ group, setups }: { group: SignalGroup; setups?: SetupCard[] }) {
  const grade = group.grade
  const base = group.market_id.split('-')[0] ?? ''
  const qualified = grade === 'EVIDENCE_QUALIFIED'
  const trig = group.trigger_close_ts
  const first = group.variants[0]!
  const plans = group.variants.length
  const o = first.outcomes
  const period = findSetup(setups, first)?.outcome_period
  const direction = first.direction === 'SHORT' ? 'Short' : 'Long'

  // The plan levels are not repeated per card (T-A5-18 item 2); the short notice is (T-A5-20 TXT03), the full text sits
  // once at the end of the feed. The figures show only with a dated period (TXT02) and name their plan when there are two
  // (TXT05); the spoken label carries the same caption.
  const shown = datedOutcomes(o, period)
  const caption = shown ? shortSampleLine(shown.o, shown.period, plans > 1 ? 1 : undefined) : null
  const a11y = signalCardLabel({
    asset: assetName(base),
    caption,
    direction: direction === 'Short' ? 'short' : 'long',
    grade,
    plans,
    rule: plainRuleName(first),
    trigger: `at the ${utcTime(trig)} close on ${utcShort(trig).split(' ').slice(0, 2).join(' ')}`,
  })

  return (
    <PressableCard
      accessibilityHint="Opens the evidence, indicator context and forward record"
      accessibilityLabel={a11y}
      onPress={() => router.push({ params: { id: first.id }, pathname: '/discover/signal/[id]' })}
      style={{ borderColor: qualified ? 'rgba(14,92,72,0.22)' : color.hairline, gap: 12 }}
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <AssetMark asset={base} />
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="small">{`${base} / USD · 1h`}</T>
          <T variant="cardTitle">{plainRuleName(first)}</T>
        </View>
      </View>

      <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <GradeBadge grade={grade} withKind />
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
          <Icon name="arrow-up-right" size={13} tone={qualified ? color.brand : color.inkMuted} />
          <T tone={color.ink} variant="small">
            {direction}
          </T>
        </View>
      </View>
      {group.gradesDiffer ? (
        <T variant="micro">The two plans have different grades; this shows the more cautious one.</T>
      ) : null}

      {first.status !== 'PUBLISHED' ? <StatusLine signal={first} /> : null}

      {shown && caption ? (
        <View style={{ gap: 6 }}>
          <OutcomeBar sl={shown.o.sl_first} timeout={shown.o.timeout} tp={shown.o.tp_first} />
          <T variant="micro">{caption}</T>
        </View>
      ) : o ? (
        // The mix exists but its dates are not loaded: no percentages until both are known.
        <T variant="micro">Past outcomes: — (test period not loaded)</T>
      ) : (
        <T variant="micro">No past simulated trades mix is available for this rule.</T>
      )}

      {isSwapEnabled() ? <SwapEntry base={base} signalId={first.id} /> : null}

      <View style={{ borderTopColor: color.hairline, borderTopWidth: 1, gap: 6, paddingTop: 10 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6, justifyContent: 'space-between' }}>
          <T style={{ flex: 1 }} variant="micro">{`Triggered ${utcShort(trig)} UTC`}</T>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
            <T tone={color.brand} variant="small">{`${plans} tested plan${plans > 1 ? 's' : ''} · see details`}</T>
            <Icon name="arrow-right" size={14} tone={color.brand} />
          </View>
        </View>
        <T style={{ fontSize: 11 }} variant="micro">
          {CARD_NOTICE}
        </T>
      </View>
    </PressableCard>
  )
}

// Swap entry (ADR 0004): SOL ↔ USDC only in P0. Opens the review screen; never trades from the card.
// Kill switch (T-A5-05): while EXPO_PUBLIC_SWAP_ENABLED is not "true", there is no swap CTA, only the notice.
export function SwapEntry({ base, signalId, market }: { base: string; signalId?: string; market?: string }) {
  if (!isSwapEnabled()) {
    return (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
        <Icon name="arrow-down-up" size={13} tone={color.inkMuted} />
        <T variant="micro">{SWAP_DISABLED_NOTICE}</T>
      </View>
    )
  }
  if (base !== 'SOL') {
    return (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
        <Icon name="arrow-down-up" size={13} tone={color.inkMuted} />
        <T variant="micro">{`${base} swaps via wrapped tokens on Solana · planned`}</T>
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
      variant="light"
    />
  )
}
