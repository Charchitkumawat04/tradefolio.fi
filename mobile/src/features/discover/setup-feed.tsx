import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { color, radius } from '@/theme/tokens'
import { Sparkline } from '@/features/charts/sparkline'
import { Button, Card, Eyebrow, Icon, type IconName, IconTile, Segmented, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

// The setup feed (GET /v1/setups) is PROVISIONAL and not evaluated yet (ADR 0002, T-A3-03).
// Everything below the "Preview" control renders FIXTURE content only, visibly labelled as such,
// so the four contract states can be designed and reviewed without inventing statistics.

type FeedState = 'SETUPS' | 'NO_RELIABLE_SETUP' | 'INSUFFICIENT_EVIDENCE' | 'DATA_STALE'

interface FixtureSetup {
  pair: string
  name: string
  direction: 'LONG' | 'SHORT'
  horizonBars: number
  outcomes: { tp: number; sl: number; timeout: number; n: number; nEff: number }
  shape: number[]
}

// Round, obviously schematic numbers. Not derived from any data.
const FIXTURE_SETUPS: FixtureSetup[] = [
  {
    direction: 'LONG',
    horizonBars: 24,
    name: 'Placeholder rule A',
    outcomes: { n: 100, nEff: 50, sl: 0.3, timeout: 0.3, tp: 0.4 },
    pair: 'SOL / USD · 1h',
    shape: [4, 5, 4, 6, 5, 7, 6, 8, 7, 9, 8, 10],
  },
  {
    direction: 'SHORT',
    horizonBars: 12,
    name: 'Placeholder rule B',
    outcomes: { n: 100, nEff: 40, sl: 0.4, timeout: 0.2, tp: 0.4 },
    pair: 'ETH / USD · 1h',
    shape: [9, 8, 9, 7, 8, 6, 7, 5, 6, 5, 4, 4],
  },
]

const FIXTURE_REASONS: Record<Exclude<FeedState, 'SETUPS'>, string> = {
  DATA_STALE: 'Fixture text: the newest completed hourly bar is older than the freshness threshold, so setups are paused.',
  INSUFFICIENT_EVIDENCE: 'Fixture text: too few independent past cases to say anything useful about this rule yet.',
  NO_RELIABLE_SETUP: 'Fixture text: no rule met the publication bar on the reserved test period after costs.',
}

export function ResearchFeed() {
  const [preview, setPreview] = useState<FeedState>('NO_RELIABLE_SETUP')
  return (
    <View style={{ gap: 14 }}>
      <Card tone="tint">
        <Eyebrow label="Research feed" />
        <T variant="cardTitle">Setups appear here after the locked evaluation.</T>
        <T variant="body">
          Each rule is tested the same way on SOL, BTC and ETH hourly history, with fees and slippage. If nothing clears the
          bar, this feed will say so rather than show a forced signal.
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Button icon="play" label="Try a history challenge" onPress={() => router.push('/play')} variant="primary" />
          <Button label="How we test" onPress={() => router.push('/profile/methodology')} variant="light" />
        </View>
      </Card>

      <View style={{ gap: 10 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
          <T variant="bodyStrong">Feed states preview</T>
          <Tag label="Fixture · not market data" />
        </View>
        <Segmented
          accessibilityLabel="Preview a feed state"
          onChange={setPreview}
          options={[
            { key: 'SETUPS', label: 'Setups' },
            { key: 'NO_RELIABLE_SETUP', label: 'None' },
            { key: 'INSUFFICIENT_EVIDENCE', label: 'Thin' },
            { key: 'DATA_STALE', label: 'Stale' },
          ]}
          value={preview}
        />
        {preview === 'SETUPS' ? (
          FIXTURE_SETUPS.map((s) => <FixtureSetupCard key={s.name} setup={s} />)
        ) : (
          <FeedStateCard reason={FIXTURE_REASONS[preview]} state={preview} />
        )}
      </View>
    </View>
  )
}

export function FeedStateCard({ state, reason }: { state: Exclude<FeedState, 'SETUPS'>; reason: string }) {
  const cfg: Record<typeof state, { icon: IconName; title: string; tone: 'amber' | 'grey' }> = {
    DATA_STALE: { icon: 'clock', title: 'Market data is out of date', tone: 'amber' },
    INSUFFICIENT_EVIDENCE: { icon: 'layers', title: 'Not enough evidence yet', tone: 'grey' },
    NO_RELIABLE_SETUP: { icon: 'circle-minus', title: 'No reliable setup right now', tone: 'grey' },
  }
  const c = cfg[state]
  return (
    <Card dashed>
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
      <T variant="body">{reason}</T>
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

function FixtureSetupCard({ setup }: { setup: FixtureSetup }) {
  const { outcomes: o } = setup
  return (
    <Card
      dashed
      style={{ gap: 14 }}
    >
      <View
        accessibilityLabel={`Fixture card, not market data. ${setup.pair}, ${setup.name}, ${setup.direction === 'LONG' ? 'long' : 'short'} research hypothesis, ${setup.horizonBars} hour horizon.`}
        accessible
        style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}
      >
        <IconTile label={setup.pair[0]} />
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="small">{setup.pair}</T>
          <T variant="cardTitle">{setup.name}</T>
        </View>
        <Tag label="Fixture" />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Tag label={`${setup.direction === 'LONG' ? 'Long' : 'Short'} idea · hypothesis`} tone="mint" />
        <Tag label={`Horizon ${setup.horizonBars}h`} tone="grey" />
      </View>
      <Sparkline height={52} muted values={setup.shape} />
      <OutcomeBar sl={o.sl} timeout={o.timeout} tp={o.tp} />
      <T variant="micro">
        {`Past cases ${o.n} (${o.nEff} non-overlapping) · placeholder numbers, no setup has been evaluated`}
      </T>
    </Card>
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
