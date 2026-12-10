import { router } from 'expo-router'
import { View } from 'react-native'

import type { SetupCard, SignalRecord } from '@/features/data/api'
import { assetName, utcShort, utcTime } from '@/features/data/format'
import { findSetup } from '@/features/data/hooks'
import { OutcomeBar } from '@/features/discover/setup-feed'
import { monthYear } from '@/features/charts/tv/overlays'
import type { SignalGroup } from '@/features/signals/group'
import { groupTitle } from '@/features/signals/group'
import { GRADE, type EvidenceGrade, netRText, SIGNAL_NOTICE, statusText } from '@/features/signals/signal-types'
import { isSwapEnabled, SWAP_DISABLED_NOTICE } from '@/features/swap/flags'
import { color, radius } from '@/theme/tokens'
import { Button, Icon, IconTile, PressableCard, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

export function GradeBadge({ grade, size = 'small' }: { grade: EvidenceGrade; size?: 'small' | 'large' }) {
  const g = GRADE[grade]
  return (
    <View
      accessibilityLabel={`Evidence grade: ${g.text}`}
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
        {g.text}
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

export function StatusLine({ signal }: { signal: SignalRecord }) {
  const net = signal.status === 'RESOLVED' ? netRText(signal.net_r) : null
  const open = signal.status !== 'RESOLVED'
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
      <Icon name={open ? 'clock' : 'flag'} size={13} tone={color.inkMuted} />
      <T style={{ flex: 1 }} tone={color.ink} variant="small">
        {`${statusText(signal)}${net ? ` · ${net}` : ''}`}
      </T>
    </View>
  )
}

export function SignalCard({ group, setups }: { group: SignalGroup; setups?: SetupCard[] }) {
  const grade = group.grade
  const g = GRADE[grade]
  const base = group.market_id.split('-')[0] ?? ''
  const pair = `${base} / USD · 1h`
  const qualified = grade === 'EVIDENCE_QUALIFIED'
  const trig = group.trigger_close_ts
  const first = group.variants[0]!

  const a11y = [
    `${assetName(base)}, ${groupTitle(group)}.`,
    `${g.kind}, long, evidence grade ${g.text}.`,
    `Triggered at the ${utcTime(trig)} close on ${utcShort(trig).split(' ').slice(0, 2).join(' ')}.`,
    ...group.variants.map(
      (v, i) =>
        `Plan ${i + 1}: ${v.sl_pct && v.tp_pct ? `stop ${(v.sl_pct * 100).toFixed(1)} percent below entry, target ${(v.tp_pct * 100).toFixed(1)} percent above, ${v.horizon_bars} hour limit.` : 'levels not available.'} ${statusText(v)}.`,
    ),
    SIGNAL_NOTICE,
  ].join(' ')

  return (
    <PressableCard
      accessibilityHint="Opens the evidence, indicator context and forward record"
      accessibilityLabel={a11y}
      onPress={() => router.push({ params: { id: first.id }, pathname: '/discover/signal/[id]' })}
      style={{ borderColor: qualified ? 'rgba(14,92,72,0.22)' : color.hairline, gap: 14 }}
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <IconTile label={base[0]} />
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="small">{pair}</T>
          <T variant="cardTitle">{groupTitle(group)}</T>
        </View>
        {group.variants.length > 1 ? <Tag label="2 plans" tone="grey" /> : null}
      </View>

      <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <GradeBadge grade={grade} />
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
          <Icon name="arrow-up-right" size={13} tone={qualified ? color.brand : color.inkMuted} />
          <T tone={color.ink} variant="small">{`${g.kind} · long`}</T>
        </View>
      </View>

      {group.variants.map((v, i) => (
        <PlanBlock
          index={i}
          key={v.id}
          letter={group.variants.length > 1}
          setup={findSetup(setups, v)}
          showGrade={group.gradesDiffer}
          signal={v}
        />
      ))}

      <SwapEntry base={base} signalId={first.id} />

      <View style={{ borderTopColor: color.hairline, borderTopWidth: 1, gap: 4, paddingTop: 10 }}>
        <T variant="micro">{`Triggered at the ${utcShort(trig)} UTC close · reference entry is the next hourly open`}</T>
        <T style={{ fontSize: 11 }} variant="micro">
          {SIGNAL_NOTICE}
        </T>
      </View>
    </PressableCard>
  )
}

function PlanBlock({
  signal,
  setup,
  index,
  letter,
  showGrade,
}: {
  signal: SignalRecord
  setup?: SetupCard
  index: number
  letter: boolean
  showGrade: boolean
}) {
  const o = signal.outcomes
  const period = periodText(setup)
  return (
    <View style={{ backgroundColor: color.page, borderRadius: radius.tile, gap: 10, padding: 10 }}>
      {letter ? (
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
          <T tone={color.ink} variant="bodyStrong">{`Plan ${index + 1}`}</T>
          {showGrade ? <GradeBadge grade={signal.evidence_grade ?? 'PENDING'} /> : null}
        </View>
      ) : null}
      {signal.sl_pct && signal.tp_pct ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <PlanCell
            label="Entry"
            value={signal.reference_entry_ts ? utcTime(signal.reference_entry_ts).replace(' UTC', '') : 'next'}
          />
          <PlanCell label="Stop" tone={color.coralInk} value={pctLevel(signal.sl_pct, '−')} />
          <PlanCell label="Target" tone={color.brand} value={pctLevel(signal.tp_pct, '+')} />
          <PlanCell label="Limit" value={`${signal.horizon_bars}h`} />
        </View>
      ) : null}
      <StatusLine signal={signal} />
      {o ? (
        <>
          <OutcomeBar sl={o.sl_first} timeout={o.timeout} tp={o.tp_first} />
          <T variant="micro">
            {`Past cases${period ? ` (${period}, train and validation)` : ' (train and validation)'}: ${o.n}${o.n_effective ? `, ${o.n_effective} non-overlapping` : ''} · observed fractions, not a probability`}
          </T>
        </>
      ) : (
        <T variant="micro">No past-case mix is available for this rule.</T>
      )}
    </View>
  )
}

function PlanCell({ label, value, tone = color.ink }: { label: string; value: string; tone?: string }) {
  return (
    <View
      style={{
        backgroundColor: color.white,
        borderRadius: radius.tile,
        flex: 1,
        gap: 2,
        paddingHorizontal: 8,
        paddingVertical: 8,
      }}
    >
      <T numberOfLines={1} style={{ fontSize: 9.5 }} tone={color.inkMuted} variant="eyebrow">
        {label}
      </T>
      <T numberOfLines={1} style={{ fontSize: 13.5 }} tone={tone} variant="bodyStrong">
        {value}
      </T>
    </View>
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
