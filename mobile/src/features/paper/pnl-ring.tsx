// T-PD-26: the net paper result ring at the top of the paper portfolio. Two segments: winning closed paper trades
// (green) against losing ones (red, absolute). No closed trade: an empty grey ring. The centre says the figure with its
// sign, so colour is never the only signal.
//
// T-PD-29: the empty track is `lineStrong`, which keeps 3 : 1 against every stop of the page gradient and against
// white. `paperSunk` was almost the page's own colour (about 1 : 1), so the empty ring could not be seen.

import { View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'

import { color, space } from '@/theme/tokens'
import { T } from '@/ui/text'

import { signedMicroUsd } from './paper-format'
import { ringFractions, ringText, type RingSums } from './trade-summary'

const SIZE = 220
const STROKE = 22
const R = (SIZE - STROKE) / 2
const C = 2 * Math.PI * R
/** The gap between the two segments, as a length along the ring. */
const GAP = 6
/** The ring with nothing on it. */
export const RING_TRACK = color.lineStrong

export function PnlRing({ sums, journey }: { sums: RingSums; journey: number }) {
  const f = ringFractions(sums)
  const text = ringText(sums, journey)
  const both = f.win > 0 && f.loss > 0
  const winLen = Math.max(0, f.win * C - (both ? GAP : 0))
  const lossLen = Math.max(0, f.loss * C - (both ? GAP : 0))
  const tone = sums.netMicro > 0 ? color.up : sums.netMicro < 0 ? color.down : color.ink
  return (
    <View accessibilityLabel={text.a11y} accessible style={{ alignItems: 'center', paddingVertical: space[2] }}>
      <View style={{ height: SIZE, width: SIZE }}>
        {/* Starts at the top and runs clockwise: wins first, then losses. */}
        <Svg height={SIZE} style={{ transform: [{ rotate: '-90deg' }] }} width={SIZE}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} fill="none" r={R} stroke={RING_TRACK} strokeWidth={STROKE} />
          {winLen > 0 ? (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              fill="none"
              r={R}
              stroke={color.up}
              strokeDasharray={`${winLen} ${C}`}
              strokeLinecap="butt"
              strokeWidth={STROKE}
            />
          ) : null}
          {lossLen > 0 ? (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              fill="none"
              r={R}
              stroke={color.down}
              strokeDasharray={`${lossLen} ${C}`}
              strokeDashoffset={-(f.win * C)}
              strokeLinecap="butt"
              strokeWidth={STROKE}
            />
          ) : null}
        </Svg>
        <View
          style={{
            alignItems: 'center',
            bottom: 0,
            justifyContent: 'center',
            left: STROKE + space[2],
            position: 'absolute',
            right: STROKE + space[2],
            top: 0,
          }}
        >
          <T style={{ textAlign: 'center' }} variant="meta">
            {text.label}
          </T>
          {text.empty ? (
            <T style={{ textAlign: 'center' }} variant="body">
              {text.empty}
            </T>
          ) : (
            <T adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={1} tone={tone} variant="figure">
              {text.value}
            </T>
          )}
          <T style={{ textAlign: 'center' }} variant="meta">
            {text.journey}
          </T>
        </View>
      </View>
      {text.empty ? null : (
        <View style={{ flexDirection: 'row', gap: space[4], marginTop: space[2] }}>
          <Legend label="Won" swatch={color.up} value={signedMicroUsd(sums.winsMicro)} />
          <Legend label="Lost" swatch={color.down} value={signedMicroUsd(-sums.lossesMicro)} />
        </View>
      )}
    </View>
  )
}

function Legend({ label, value, swatch }: { label: string; value: string; swatch: string }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[1] }}>
      <View style={{ backgroundColor: swatch, borderRadius: 4, height: 10, width: 10 }} />
      <T variant="meta">{`${label} ${value}`}</T>
    </View>
  )
}
