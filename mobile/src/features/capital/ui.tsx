// Small pieces shared by the capital and payment screens (PLAN_DIARY.md (e), (f), (j)): key and value rows, the
// checkbox row, the amount field and the transaction row. Tokens and type roles only; nothing new in colour or type.

import type { ReactNode } from 'react'
import { Pressable, TextInput, View } from 'react-native'

import { color, font, radius, space } from '@/theme/tokens'
import { Icon } from '@/ui/primitives'
import { T } from '@/ui/text'

export function shortAddress(a: string, n = 4): string {
  return a.length <= n * 2 + 1 ? a : `${a.slice(0, n)}…${a.slice(-n)}`
}

/** A key and its value on one line; the value wraps. */
export function KeyValue({ k, v }: { k: string; v: ReactNode }) {
  return (
    <View accessible style={{ flexDirection: 'row', gap: space[4], paddingVertical: 6 }}>
      <T style={{ width: 120 }} tone={color.muted} variant="note">
        {k}
      </T>
      <View style={{ flex: 1 }}>{typeof v === 'string' ? <T variant="note">{v}</T> : v}</View>
    </View>
  )
}

/**
 * "Transaction · 5xKq…9fGh", and the full signature below it in a selectable box (long-press to copy: the app has no
 * clipboard module, and none is added for this).
 */
export function TransactionRow({ signature }: { signature: string }) {
  return (
    <View style={{ gap: space[2] }}>
      <KeyValue k="Transaction" v={shortAddress(signature, 6)} />
      <View style={{ backgroundColor: color.paperSunk, borderRadius: radius.sm, padding: space[3] }}>
        <T accessibilityLabel={`Transaction signature ${signature}`} selectable variant="mono">
          {signature}
        </T>
      </View>
    </View>
  )
}

export function CheckRow({ checked, label, onChange, disabled }: { checked: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={{ alignItems: 'flex-start', flexDirection: 'row', gap: space[3], minHeight: 48, paddingVertical: space[2] }}
    >
      <Icon name={checked ? 'square-check-big' : 'square'} size={24} tone={disabled ? color.muted : color.ink} />
      <T style={{ flex: 1 }} variant="body">
        {label}
      </T>
    </Pressable>
  )
}

export function AmountField({
  label,
  value,
  onChange,
  helper,
  error,
  locked,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  helper: string
  error: string | null
  locked: boolean
}) {
  return (
    <View style={{ gap: space[2] }}>
      <T style={{ fontFamily: font.sansMedium }} variant="note">
        {label}
      </T>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: locked ? color.paperSunk : color.paper,
          borderColor: error ? color.down : color.lineStrong,
          borderRadius: radius.sm,
          borderWidth: 1,
          flexDirection: 'row',
          gap: space[2],
          minHeight: 52,
          paddingHorizontal: space[4],
        }}
      >
        <T variant="body">$</T>
        <TextInput
          accessibilityLabel={label}
          editable={!locked}
          inputMode="decimal"
          keyboardType="decimal-pad"
          onChangeText={onChange}
          placeholder="0.00"
          placeholderTextColor={color.muted}
          style={{ color: color.ink, flex: 1, fontFamily: font.sans, fontSize: 17, paddingVertical: space[3] }}
          value={value}
        />
      </View>
      {error ? (
        <T accessibilityLiveRegion="polite" tone={color.down} variant="meta">
          {error}
        </T>
      ) : (
        <T variant="meta">{helper}</T>
      )}
    </View>
  )
}

/** The box that shows a message word for word (the note), selectable. */
export function WordForWord({ text }: { text: string }) {
  return (
    <View style={{ backgroundColor: color.paperSunk, borderRadius: radius.sm, padding: space[3] }}>
      <T selectable variant="meta">
        {text}
      </T>
    </View>
  )
}
