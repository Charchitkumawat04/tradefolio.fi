import { useState } from 'react'
import { type KeyboardTypeOptions, TextInput, View, type ViewStyle } from 'react-native'

import { color, font, radius, space } from '@/theme/tokens'
import { Icon } from '@/ui/primitives'
import { T } from '@/ui/text'

/**
 * A labelled input (PLAN_DIARY.md (b).1). Label above in `noteStrong` (" (optional)" in `note` `muted`); a 52 dp
 * `paperSunk` box, radius `sm`, no border, 1.5 dp `brand` border when focused and `down` on an error; the unit inside the
 * box in `muted` ("$" before, "%" or "×" after). Under the box: the error (replaces the computed line), the computed
 * line, the helper.
 */
export function Field(p: {
  label: string
  optional?: boolean
  value: string
  onChangeText: (s: string) => void
  onBlur?: () => void
  placeholder?: string
  prefix?: string
  suffix?: string
  keyboardType?: KeyboardTypeOptions
  error?: string | null
  computed?: string | null
  /** The amount the typed text will be saved as ("$1,000.50"); shown when it is not exactly what was typed. */
  reads?: string | null
  helper?: string | null
  /** Extra lines under the helper (for example "Today's limit is still 3"). */
  extra?: string | null
  /** Accessible label, e.g. "Trading capital, US dollars". */
  accessibilityLabel: string
  disabled?: boolean
  multiline?: boolean
  maxLength?: number
  /** Show "84 of 100" from this many characters. */
  counterFrom?: number
  autoFocus?: boolean
  style?: ViewStyle
  hideLabel?: boolean
  /** Multiline that grows with its text instead of stopping at three lines (T-PD-08 B7). */
  grow?: boolean
}) {
  const [focused, setFocused] = useState(false)
  const border = p.error ? color.down : focused ? color.brand : 'transparent'
  const showCounter = p.maxLength !== undefined && p.counterFrom !== undefined && p.value.length >= p.counterFrom
  return (
    <View style={[{ gap: 6 }, p.style]}>
      {p.hideLabel ? null : (
        <T variant="noteStrong">
          {p.label}
          {p.optional ? (
            <T tone={color.muted} variant="note">
              {' (optional)'}
            </T>
          ) : null}
        </T>
      )}
      <View
        style={{
          alignItems: p.multiline ? 'flex-start' : 'center',
          backgroundColor: color.paperSunk,
          borderColor: border,
          borderRadius: radius.sm,
          borderWidth: 1.5,
          flexDirection: 'row',
          gap: space[2],
          minHeight: 52,
          opacity: p.disabled ? 0.6 : 1,
          paddingHorizontal: space[4],
        }}
      >
        {p.prefix ? (
          <T tone={color.muted} variant="body">
            {p.prefix}
          </T>
        ) : null}
        <TextInput
          accessibilityLabel={p.accessibilityLabel}
          autoFocus={p.autoFocus}
          editable={!p.disabled}
          keyboardType={p.keyboardType}
          maxLength={p.maxLength}
          multiline={p.multiline}
          onBlur={() => {
            setFocused(false)
            p.onBlur?.()
          }}
          onChangeText={p.onChangeText}
          onFocus={() => setFocused(true)}
          placeholder={p.placeholder}
          placeholderTextColor={color.muted}
          style={{
            color: color.ink,
            flex: 1,
            fontFamily: font.sans,
            fontSize: 16,
            fontVariant: ['tabular-nums'],
            // A growing field (a rule) shows all of its text; other multiline fields stop at three lines.
            maxHeight: p.multiline && !p.grow ? 24 * 3 + 24 : undefined,
            minHeight: 48,
            paddingVertical: p.multiline ? 12 : 0,
          }}
          value={p.value}
        />
        {p.suffix ? (
          <T tone={color.muted} variant="body">
            {p.suffix}
          </T>
        ) : null}
      </View>
      {p.error ? (
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
          <Icon name="circle-alert" size={14} tone={color.down} />
          <T accessibilityLiveRegion="polite" style={{ flex: 1 }} tone={color.down} variant="meta">
            {p.error}
          </T>
        </View>
      ) : (
        <>
          {p.reads && `${p.prefix ?? ''}${p.value.trim()}` !== p.reads ? (
            <T tone={color.ink2} variant="note">{`Saves as ${p.reads}`}</T>
          ) : null}
          {p.computed ? (
            <T tone={color.ink2} variant="note">
              {p.computed}
            </T>
          ) : null}
        </>
      )}
      {p.helper ? <T variant="meta">{p.helper}</T> : null}
      {p.extra ? <T variant="meta">{p.extra}</T> : null}
      {showCounter ? <T variant="meta">{`${p.value.length} of ${p.maxLength}`}</T> : null}
    </View>
  )
}
