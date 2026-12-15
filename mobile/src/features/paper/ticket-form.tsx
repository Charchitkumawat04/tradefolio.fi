import { View } from 'react-native'

import { microUsd, priceMicro } from '@/features/paper/paper-format'
import { space } from '@/theme/tokens'
import { Field } from '@/ui/field'
import { Chip, Segmented } from '@/ui/primitives'
import { T } from '@/ui/text'

import {
  ESTIMATE_LINE,
  LEVERAGE_QUICK,
  MARGIN_PCTS,
  marginAtPct,
  parseLeverage,
  type Readout,
  READOUT,
  type Side,
  sideWord,
  TICKET_NOTICE,
} from './ticket'

// T-PD-28 A: the parts of the paper ticket, shared by "New paper trade" and the signal's paper order card.

export function SideSwitch({ side, onChange }: { side: Side; onChange: (s: Side) => void }) {
  // Words on both options, never colour alone.
  return (
    <Segmented
      accessibilityLabel="Long or short"
      onChange={(k) => onChange(k as Side)}
      options={(['long', 'short'] as const).map((s) => ({ key: s, label: sideWord(s) }))}
      value={side}
    />
  )
}

/** Founder change: a typed whole number 1× to 125×, with quick buttons 1× 2× 5× 10× 25×. */
export function LeverageField({ text, onChange, error }: { text: string; onChange: (t: string) => void; error: string | null }) {
  const n = parseLeverage(text)
  return (
    <View style={{ gap: space[2] }}>
      <Field
        accessibilityLabel="Leverage, a whole number from 1 to 125"
        error={error}
        keyboardType="number-pad"
        label="Leverage"
        maxLength={4}
        onChangeText={onChange}
        suffix="×"
        value={text}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LEVERAGE_QUICK.map((v) => (
          <Chip
            accessibilityLabel={`Leverage ${v}×`}
            key={v}
            label={`${v}×`}
            onPress={() => onChange(String(v))}
            selected={n === v}
          />
        ))}
      </View>
    </View>
  )
}

export function MarginField({
  text,
  onChange,
  cashMicro,
  error,
}: {
  text: string
  onChange: (t: string) => void
  cashMicro: number | null
  error: string | null
}) {
  return (
    <View style={{ gap: space[2] }}>
      <Field
        accessibilityLabel="Margin, whole virtual dollars from your paper balance"
        error={error}
        helper={cashMicro === null ? null : `Available paper balance ${microUsd(cashMicro, 0)}.`}
        keyboardType="number-pad"
        label="Margin (virtual)"
        maxLength={9}
        onChangeText={onChange}
        prefix="$"
        value={text}
      />
      {cashMicro !== null && cashMicro > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {MARGIN_PCTS.map((p) => {
            const v = marginAtPct(cashMicro, p)
            return (
              <Chip
                accessibilityLabel={`${p}% of the balance, ${microUsd(v * 1_000_000, 0)}`}
                key={p}
                label={`${p}%`}
                onPress={() => onChange(String(v))}
                selected={v > 0 && text.trim() === String(v)}
              />
            )
          })}
        </View>
      ) : null}
    </View>
  )
}

/** Live as the user types: position size, liquidation price, loss at stop, fees. */
export function ReadoutRows({ r }: { r: Readout | null }) {
  const rows: [string, string][] = [
    [READOUT.position, r ? microUsd(r.positionMicro) : '—'],
    [
      READOUT.liquidation,
      !r || r.liquidationMicro === undefined ? '—' : r.liquidationMicro === null ? READOUT.none : `≈ ${priceMicro(r.liquidationMicro)}`,
    ],
    [READOUT.loss, r?.lossAtStopMicro != null ? `${microUsd(r.lossAtStopMicro)}, fees included` : '—'],
    [READOUT.fees, r ? `≈ ${microUsd(r.feesMicro)}, both sides` : '—'],
  ]
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: space[1] }}>
      {rows.map(([k, v]) => (
        <View accessibilityLabel={`${k}: ${v}`} accessible key={k} style={{ flexDirection: 'row', gap: space[3] }}>
          <T style={{ flex: 1 }} variant="note">
            {k}
          </T>
          <T variant="noteStrong">{v}</T>
        </View>
      ))}
      <T variant="meta">{ESTIMATE_LINE}</T>
    </View>
  )
}

export function TicketNotice() {
  return <T variant="noteStrong">{TICKET_NOTICE}</T>
}
