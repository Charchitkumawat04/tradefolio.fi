import { router } from 'expo-router'
import { View } from 'react-native'

import type { SetupCard, SetupFeedState } from '@/features/data/api'
import { monthYear } from '@/features/charts/tv/overlays'
import { GRADE } from '@/features/signals/signal-types'
import { color, radius } from '@/theme/tokens'
import { Button, Card, Icon, type IconName, IconTile, Tag } from '@/ui/primitives'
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
          <T variant="mono" style={{ fontSize: 10 }}>{`state · ${state}`}</T>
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
        const period = s.outcome_period
          ? `${monthYear(s.outcome_period.from_ts)} – ${monthYear(s.outcome_period.to_ts)}`
          : null
        return (
          <Card key={s.id} style={{ gap: 12 }}>
            <View
              accessibilityLabel={`${s.market_id.split('-')[0]} ${s.name}, ${g.text}.`}
              accessible
              style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}
            >
              <IconTile label={s.market_id[0]} />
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
            <OutcomeBar sl={s.outcomes.sl_first} timeout={s.outcomes.timeout} tp={s.outcomes.tp_first} />
            <T variant="micro">
              {`Past cases${period ? ` (${period}, train and validation)` : ''}: ${s.outcomes.n}${s.outcomes.n_effective ? `, ${s.outcomes.n_effective} non-overlapping` : ''} · observed fractions, not a probability`}
            </T>
          </Card>
        )
      })}
    </View>
  )
}

// TP-first / SL-first / timeout mix: historical observed fractions, not a probability.
// Conveyed by text and icon as well as colour (V4 §9).
export function OutcomeBar({ tp, sl, timeout }: { tp: number; sl: number; timeout: number }) {
  const pctTxt = (v: number) => `${Math.round(v * 100)}%`
  return (
    <View
      accessibilityLabel={`Historical outcome mix: take-profit first ${pctTxt(tp)}, stop-loss first ${pctTxt(sl)}, timeout ${pctTxt(timeout)}. Observed fractions, not a probability.`}
      accessible
      style={{ gap: 8 }}
    >
      <View style={{ borderRadius: 100, flexDirection: 'row', gap: 3, height: 8, overflow: 'hidden' }}>
        <View style={{ backgroundColor: color.brand400, flex: tp }} />
        <View style={{ backgroundColor: color.coral, flex: sl }} />
        <View style={{ backgroundColor: color.grey100, flex: timeout }} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Legend icon="target" label={`TP first ${pctTxt(tp)}`} tone={color.brand} />
        <Legend icon="octagon" label={`SL first ${pctTxt(sl)}`} tone={color.coralInk} />
        <Legend icon="clock" label={`Timeout ${pctTxt(timeout)}`} tone={color.inkMuted} />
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
