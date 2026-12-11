import { router } from 'expo-router'
import { View } from 'react-native'

import type { SetupCard, SetupFeedState } from '@/features/data/api'
import { GRADE, outcomeLegend, setupCardView } from '@/features/signals/signal-types'
import { color, radius } from '@/theme/tokens'
import { AssetMark } from '@/ui/coin'
import { Button, Card, Icon, type IconName, Tag } from '@/ui/primitives'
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
    <Card>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: c.tone === 'amber' ? color.amberTint : color.mint100,
            borderRadius: radius.tile,
            height: 40,
            justifyContent: 'center',
            width: 40,
          }}
        >
          <Icon name={c.icon} size={19} tone={c.tone === 'amber' ? color.amberInk : color.brand} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="cardTitle">{c.title}</T>
        </View>
      </View>
      <T variant="body">{reason ?? c.fallback}</T>
      {detail ? <T variant="small">{detail}</T> : null}
      {state === 'DATA_STALE' ? (
        <T variant="small">Charts stay visible with a stale label; nothing is presented as current.</T>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Button icon="play" label="Practise on history" onPress={() => router.push('/play')} variant="light" />
        </View>
      )}
    </Card>
  )
}

/** Cards for state `SETUPS`: only used once a rule has a gradable result; each shows grade, sample and period. */
export function SetupsList({ setups }: { setups: SetupCard[] }) {
  return (
    <View style={{ gap: 12 }}>
      {setups.map((s) => {
        const g = GRADE[s.evidence_grade]
        // Percentages only with a usable dated period (T-A5-23); the gate formats the dates.
        const view = setupCardView(s)
        return (
          <Card key={s.id} style={{ gap: 12 }}>
            <View
              accessibilityLabel={`${s.market_id.split('-')[0]} ${s.name}, ${g.text}.`}
              accessible
              style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}
            >
              <AssetMark asset={s.market_id.split('-')[0] ?? ''} />
              <View style={{ flex: 1, gap: 1 }}>
                <T variant="small">{`${s.market_id.split('-')[0]} / USD · 1h`}</T>
                <T variant="cardTitle">{s.name}</T>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Tag label={g.text} tone={s.evidence_grade === 'EVIDENCE_QUALIFIED' ? 'mint' : 'grey'} />
              <Tag label={`${s.direction === 'LONG' ? 'Long' : 'Short'} idea · hypothesis`} tone="grey" />
              <Tag label={`Horizon ${s.horizon_bars}h`} tone="grey" />
            </View>
            {view.kind === 'shown' ? (
              <>
                <OutcomeBar sl={view.o.sl_first} timeout={view.o.timeout} tp={view.o.tp_first} />
                <T variant="micro">{view.caption}</T>
              </>
            ) : (
              <T variant="micro">{view.text}</T>
            )}
          </Card>
        )
      })}
    </View>
  )
}

// Target-first / stop-first / timeout mix: historical observed fractions, not a probability.
// Conveyed by text and icon as well as colour (V4 §9).
const LEGEND_STYLE = {
  sl: { icon: 'octagon', tone: color.coralInk },
  timeout: { icon: 'clock', tone: color.inkMuted },
  tp: { icon: 'target', tone: color.brand },
} as const

export function OutcomeBar({ tp, sl, timeout }: { tp: number; sl: number; timeout: number }) {
  const legend = outcomeLegend({ sl, timeout, tp })
  return (
    <View
      accessibilityLabel={`Historical outcome mix: ${legend.map((l) => l.label.toLowerCase()).join(', ')}. Observed fractions, not a probability.`}
      accessible
      style={{ gap: 8 }}
    >
      <View style={{ borderRadius: 100, flexDirection: 'row', gap: 3, height: 8, overflow: 'hidden' }}>
        <View style={{ backgroundColor: color.brand400, flex: tp }} />
        <View style={{ backgroundColor: color.coral, flex: sl }} />
        <View style={{ backgroundColor: color.grey100, flex: timeout }} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {legend.map((l) => (
          <Legend icon={LEGEND_STYLE[l.key].icon} key={l.key} label={l.label} tone={LEGEND_STYLE[l.key].tone} />
        ))}
      </View>
    </View>
  )
}

function Legend({ icon, label, tone }: { icon: IconName; label: string; tone: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
      <Icon name={icon} size={12} tone={tone} />
      <T variant="micro" tone={color.ink}>
        {label}
      </T>
    </View>
  )
}
