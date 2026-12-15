// T-PD-26: one card per paper trade. Market mark, side and leverage, entry → exit, UTC time range; the large result with
// its sign and %; how it closed; a bar showing where the exit sat between the stop and the target. Tap opens the trade.

import { router } from 'expo-router'
import { View } from 'react-native'

import type { Order } from '@/features/data/api'
import { color, radius, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { CoinMark } from '@/ui/coin'
import { T } from '@/ui/text'

import { tradeCard, type TradeCardModel } from './trade-summary'

const TONE: Record<TradeCardModel['tone'], string> = { down: color.down, flat: color.ink, up: color.up }

export function TradeCard({ order }: { order: Order }) {
  const m = tradeCard(order)
  return (
    <Card
      accessibilityHint="Opens this paper trade"
      accessibilityLabel={m.a11y}
      gap={space[3]}
      onPress={() => router.push(`/play/trade/${encodeURIComponent(m.id)}`)}
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
        <CoinMark asset={m.base} size={28} />
        <View style={{ flex: 1 }}>
          <T numberOfLines={1} variant="bodyStrong">{`${m.side} ${m.base} · ${m.prices}`}</T>
          <T variant="meta">{m.time}</T>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', flexDirection: 'row', gap: space[2], justifyContent: 'space-between' }}>
        <View style={{ flexShrink: 1 }}>
          <T tone={TONE[m.tone]} variant="figureSmall">
            {m.headline}
          </T>
          <T variant="meta">{m.how}</T>
        </View>
        {m.resultPct ? (
          <T tone={TONE[m.tone]} variant="bodyStrong">
            {m.resultPct}
          </T>
        ) : null}
      </View>
      {m.bar ? <LevelBar at={m.bar.at} kind={m.bar.kind} /> : null}
    </Card>
  )
}

/** Stop at the left, target at the right; a dot where the exit (or, while open, the fill) sat. */
function LevelBar({ at, kind }: { at: number; kind: 'exit' | 'entry' }) {
  return (
    <View
      accessibilityLabel={`${kind === 'exit' ? 'Exit' : 'Fill'} at ${Math.round(at * 100)}% of the way from stop to target`}
      accessible
      style={{ gap: 4 }}
    >
      <View style={{ backgroundColor: color.paperSunk, borderRadius: radius.full, height: 8, justifyContent: 'center' }}>
        <View
          style={{
            backgroundColor: kind === 'exit' ? color.ink : color.paper,
            borderColor: color.ink,
            borderRadius: radius.full,
            borderWidth: 2,
            height: 14,
            left: `${at * 100}%`,
            marginLeft: -7,
            position: 'absolute',
            width: 14,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T variant="meta">Stop</T>
        <T variant="meta">Target</T>
      </View>
    </View>
  )
}
