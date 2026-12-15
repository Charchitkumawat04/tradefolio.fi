import { router } from 'expo-router'
import { View } from 'react-native'

import type { SetupCard, SetupFeedState } from '@/features/data/api'
import { GRADE, outcomeLegend, setupCardView } from '@/features/signals/signal-types'
import { color, space } from '@/theme/tokens'
import { Card, CARD_GAP } from '@/ui/card'
import { CoinMark } from '@/ui/coin'
import { Button, Icon, type IconName } from '@/ui/primitives'
import { T } from '@/ui/text'

// The tested-rule feed (GET /v1/setups, contract v0.5.0). The state is shown as the server states it, with its reason;
// "no reliable setup" is a valid answer, not an error (V4 §9).

const STATE_CARD: Record<
  Exclude<SetupFeedState, 'SETUPS'>,
  { icon: IconName; title: string; tone: 'amber' | 'grey'; fallback: string }
> = {
  DATA_STALE: {
    fallback:
      'The newest completed hourly bar is older than the freshness limit, so signals are paused until data catches up.',
    icon: 'clock',
    title: 'Market data is out of date',
    tone: 'amber',
  },
  INSUFFICIENT_EVIDENCE: {
    fallback: 'There are too few independent past cases to say anything useful about these rules yet.',
    icon: 'layers',
    title: 'Not enough evidence yet',
    tone: 'grey',
  },
  NO_RELIABLE_SETUP: {
    fallback: 'No rule has cleared the publication bar after costs, so none is presented as a signal to act on.',
    icon: 'circle-minus',
    title: 'No reliable setup right now',
    tone: 'grey',
  },
}

export function FeedStateCard({
  state,
  reason,
  detail,
}: {
  state: Exclude<SetupFeedState, 'SETUPS'>
  reason?: string
  detail?: string
}) {
  const c = STATE_CARD[state]
  return (
    <Card gap={space[3]}>
      {/* No icon tile (SIMPLE_CHANGES.md §1.6): the icon sits inline with the title, in warn for stale data. */}
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
        <Icon name={c.icon} size={20} tone={c.tone === 'amber' ? color.warn : color.ink} />
        <T style={{ flex: 1 }} tone={c.tone === 'amber' ? color.warn : color.ink} variant="bodyStrong">
          {c.title}
        </T>
      </View>
      <T tone={color.muted} variant="body">
        {reason ?? c.fallback}
      </T>
      {detail ? <T variant="meta">{detail}</T> : null}
      {state === 'DATA_STALE' ? (
        <T variant="meta">Charts stay visible with a stale label; nothing is presented as current.</T>
      ) : (
        <View style={{ alignItems: 'flex-start' }}>
          <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="secondary" />
        </View>
      )}
    </Card>
  )
}

/** Cards for state `SETUPS`: only used once a rule has a gradable result; each shows grade, sample and period. */
export function SetupsList({ setups }: { setups: SetupCard[] }) {
  return (
    <View style={{ gap: CARD_GAP }}>
      {setups.map((s) => {
        const g = GRADE[s.evidence_grade]
        // Percentages only with a usable dated period (T-A5-23); the gate formats the dates.
        const view = setupCardView(s)
        return (
          <Card gap={12} key={s.id}>
            <View
              accessibilityLabel={`${s.market_id.split('-')[0]} ${s.name}, ${g.text}.`}
              accessible
              style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}
            >
              <CoinMark asset={s.market_id.split('-')[0] ?? ''} />
              <View style={{ flex: 1, gap: 1 }}>
                <T variant="meta">{`${s.market_id.split('-')[0]} / USD · 1h`}</T>
                <T variant="bodyStrong">{s.name}</T>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <T variant="meta">{g.text}</T>
              <T variant="meta">{`${s.direction === 'LONG' ? 'Long' : 'Short'} idea · hypothesis`}</T>
              <T variant="meta">{`Horizon ${s.horizon_bars}h`}</T>
            </View>
            {view.kind === 'shown' ? (
              <>
                <OutcomeBar sl={view.o.sl_first} timeout={view.o.timeout} tp={view.o.tp_first} />
                <T variant="meta">{view.caption}</T>
              </>
            ) : (
              <T variant="meta">{view.text}</T>
            )}
          </Card>
        )
      })}
    </View>
  )
}

// Target-first / stop-first / timeout mix: historical observed fractions, not a probability. The three bars are all
// ink (SIMPLE_CHANGES.md §2.2): length carries the number, the label and icon carry the meaning, never colour.
const LEGEND_ICON = { sl: 'octagon', timeout: 'clock', tp: 'target' } as const

export function OutcomeBar({ tp, sl, timeout }: { tp: number; sl: number; timeout: number }) {
  const legend = outcomeLegend({ sl, timeout, tp })
  return (
    <View
      accessibilityLabel={`Historical outcome mix: ${legend.map((l) => l.label.toLowerCase()).join(', ')}. Observed fractions, not a probability.`}
      accessible
      style={{ gap: 10 }}
    >
      {legend.map((l) => {
        const share = l.key === 'tp' ? tp : l.key === 'sl' ? sl : timeout
        return (
          <View key={l.key} style={{ gap: 4 }}>
            <Legend icon={LEGEND_ICON[l.key]} label={l.label} tone={color.ink} />
            <View style={{ backgroundColor: color.paperSunk, borderRadius: 100, height: 6, overflow: 'hidden' }}>
              <View style={{ backgroundColor: color.ink, height: 6, width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
            </View>
          </View>
        )
      })}
    </View>
  )
}

function Legend({ icon, label, tone }: { icon: IconName; label: string; tone: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
      <Icon name={icon} size={12} tone={tone} />
      <T variant="meta" tone={color.ink}>
        {label}
      </T>
    </View>
  )
}
