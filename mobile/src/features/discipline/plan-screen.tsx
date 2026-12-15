import { usePreventRemove } from 'expo-router/react-navigation'
import { useEffect, useMemo, useState } from 'react'
import { Alert, Modal, Pressable, ScrollView, Switch, View } from 'react-native'

import type { AssetId } from '@/features/local/local-store'
import { color, radius, space } from '@/theme/tokens'
import { CoinMark } from '@/ui/coin'
import { Field } from '@/ui/field'
import { Button, Icon, Notice, Screen, SectionHead, Segmented } from '@/ui/primitives'
import { T } from '@/ui/text'

import { microUsd } from '@/features/paper/paper-format'

import {
  formFromPlan,
  formProblems,
  normalisedUsd,
  type NumberField,
  planFromForm,
  type PlanForm,
  samePlan,
} from './form'
import {
  COIN_NAME,
  COIN_ORDER,
  deviceTz,
  EMPTY_PLAN,
  type FactGroup,
  gmtLabel,
  hourLabel,
  limitsForToday,
  type MarginMode,
  MAX_RULE_CHARS,
  MAX_RULES,
  planFacts,
  planFigures,
  planProblems,
  type PlanField,
  savedBanner,
  tenths,
  usd,
} from './plan'
import { currentPlan, savePlan, useDiscipline } from './store'
import { DiaryLocked } from './paywall'
import { useDiaryAccess } from './use-access'
import { useNowSec } from './use-discipline'

// "My plan" (T-PD-01 P1, PLAN_DIARY.md part (b)). Stored on this phone only; each save keeps the previous version.

const MODE_HELP: Record<MarginMode, string> = {
  cross: 'All available money backs every trade.',
  isolated: 'Each trade risks only its own margin.',
  spot: 'Spot uses no leverage.',
}

const nowSec = () => Math.floor(Date.now() / 1000)
let ruleSeq = 0
const newRuleId = () => `r-${Date.now().toString(36)}-${(ruleSeq += 1)}`

export function PlanScreen() {
  const access = useDiaryAccess()
  if (access !== 'open') return <DiaryLocked access={access} />
  return <PlanEditor />
}

function PlanEditor() {
  const d = useDiscipline()
  const saved = currentPlan(d)
  const tz = deviceTz()
  const [form, setForm] = useState<PlanForm>(() => formFromPlan(saved?.plan ?? EMPTY_PLAN))
  const [touched, setTouched] = useState<Set<PlanField>>(new Set())
  const [banner, setBanner] = useState<string | null>(null)
  const [focusRule, setFocusRule] = useState<string | null>(null)

  const plan = useMemo(() => planFromForm(form), [form])
  // A field whose text does not read as one number says why, ahead of the plan's own checks (T-PD-08 B1).
  const problems: Partial<Record<PlanField, string>> = { ...planProblems(plan), ...formProblems(form) }
  const facts = planFacts(plan)
  const fig = planFigures(plan)
  const dirty = !samePlan(saved?.plan ?? null, plan)
  const canSave = dirty && Object.keys(problems).length === 0
  const now = useNowSec()
  const today = limitsForToday(d.versions, now, tz)

  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => setForm((f) => ({ ...f, [k]: v }))
  const touch = (k: PlanField) => setTouched((t) => (t.has(k) ? t : new Set(t).add(k)))
  const err = (k: PlanField) => (touched.has(k) ? (problems[k] ?? null) : null)
  const factsFor = (g: FactGroup) =>
    facts
      .filter((f) => f.group === g)
      .map((f) => <Notice icon="triangle-alert" key={f.text} title={f.text} tone="warning" />)

  // Leaving with unsaved changes (b).3.
  const [leaving, setLeaving] = useState(false)
  usePreventRemove(dirty && !leaving, ({ repeat }) => {
    Alert.alert('Leave without saving?', 'Your changes to the plan will be lost.', [
      { style: 'cancel', text: 'Keep editing' },
      {
        onPress: () => {
          setLeaving(true)
          repeat()
        },
        style: 'destructive',
        text: 'Leave',
      },
    ])
  })

  useEffect(() => {
    if (!banner) return
    const id = setTimeout(() => setBanner(null), 4000)
    return () => clearTimeout(id)
  }, [banner])

  function onSave() {
    if (!canSave) return
    const at = nowSec()
    const v = savePlan(plan, at)
    const after = limitsForToday([...d.versions, v], at, tz)
    setBanner(
      savedBanner(
        { pendingLoss: after?.pendingLoss ?? null, pendingTrades: after?.pendingTrades ?? null, version: v.version },
        at,
        tz,
        { loss: after?.maxLossPerTradeUsd ?? 0, trades: after?.maxTradesPerDay ?? 0 },
      ),
    )
    setTouched(new Set())
  }

  const num = (
    k: NumberField,
    label: string,
    unit: '$' | '%' | '×' | '',
    placeholder: string,
    extra: Partial<Parameters<typeof Field>[0]> = {},
  ) => (
    <Field
      accessibilityLabel={`${label}, ${unit === '$' ? 'US dollars' : unit === '%' ? 'per cent' : unit === '×' ? 'times' : 'number'}`}
      error={err(k)}
      keyboardType={k === 'leverage' || k === 'maxTradesPerDay' ? 'number-pad' : 'decimal-pad'}
      label={label}
      onBlur={() => touch(k)}
      onChangeText={(s) => set(k, s)}
      placeholder={placeholder}
      prefix={unit === '$' ? '$' : undefined}
      reads={unit === '$' ? normalisedUsd(form[k]) : null}
      suffix={unit === '%' || unit === '×' ? unit : undefined}
      value={form[k]}
      {...extra}
    />
  )

  const spot = form.marginMode === 'spot'
  const pendingTradesNote =
    today?.pendingTrades != null
      ? `Today's limit is still ${today.maxTradesPerDay}. The new one starts tomorrow.`
      : null
  const pendingLossNote =
    today?.pendingLoss != null
      ? `Today's limit is still ${usd(today.maxLossPerTradeUsd)}. The new one starts tomorrow.`
      : null

  return (
    <Screen
      footer={
        <View
          style={{
            backgroundColor: color.paper,
            gap: space[2],
            paddingBottom: space[3],
            paddingHorizontal: space.gutter,
            paddingTop: space[3],
          }}
        >
          {banner ? (
            <View
              accessibilityLiveRegion="polite"
              style={{ backgroundColor: color.brandTint, borderRadius: radius.md, padding: space[3] }}
            >
              <T variant="note">{banner}</T>
            </View>
          ) : null}
          <Button disabled={!canSave} label="Save plan" onPress={onSave} size="large" />
          {!canSave && Object.keys(problems).length > 0 ? (
            <T style={{ textAlign: 'center' }} variant="meta">
              Fill in capital, margin per trade and the two hard limits to save.
            </T>
          ) : null}
        </View>
      }
      gap={space[4]}
    >
      <T tone={color.muted} variant="note">
        Write your setup once. Every paper trade is checked against it.
      </T>

      {/* Capital */}
      <SectionHead title="Capital" />
      {num('capitalUsd', 'Trading capital', '$', '0.00', { helper: 'The money you trade with, in US dollars.' })}
      {num('availableUsd', 'Available to trade', '$', '0.00', {
        computed:
          plan.availableUsd !== null && fig.reserveMicro !== null && fig.reservePctTenths !== null
            ? `Kept in reserve: ${microUsd(fig.reserveMicro)}, ${tenths(fig.reservePctTenths)}% of capital.`
            : null,
      })}
      {num('monthlyTargetPct', 'Monthly target', '%', '0.0', {
        computed:
          fig.monthlyTargetMicro !== null && plan.capitalUsd !== null
            ? `That is ${microUsd(fig.monthlyTargetMicro)} a month on ${usd(plan.capitalUsd)}.`
            : null,
        helper: 'Your own aim. No trade is judged by it.',
        optional: true,
      })}

      {/* Position */}
      <SectionHead title="Position" />
      <View style={{ gap: 6 }}>
        <T variant="noteStrong">Margin mode</T>
        <Segmented
          accessibilityLabel="Margin mode"
          onChange={(m) => set('marginMode', m)}
          options={[
            { key: 'spot', label: 'Spot' },
            { key: 'isolated', label: 'Isolated' },
            { key: 'cross', label: 'Cross' },
          ]}
          value={form.marginMode}
        />
        <T variant="meta">{MODE_HELP[form.marginMode]}</T>
      </View>
      {spot ? (
        <Field
          accessibilityLabel="Target leverage, 1 times, set by spot"
          disabled
          label="Target leverage"
          onChangeText={() => undefined}
          suffix="×"
          value="1"
        />
      ) : (
        num('leverage', 'Target leverage', '×', '1')
      )}
      {num('marginPerTradeUsd', 'Margin per trade', '$', '0.00', {
        computed:
          fig.positionMicro !== null
            ? spot
              ? `Position size: ${microUsd(fig.positionMicro)}.`
              : `Position size: ${microUsd(fig.positionMicro)} (margin × leverage).`
            : null,
        helper: 'The money you put into one trade.',
      })}
      {factsFor('position')}

      {/* Exit */}
      <SectionHead title="Exit" />
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}>{num('stopLossPct', 'Stop loss', '%', '0.0')}</View>
        <View style={{ flex: 1 }}>{num('takeProfitPct', 'Take profit', '%', '0.0')}</View>
      </View>
      {fig.rewardToRiskTenths !== null ? (
        <T tone={color.ink2} variant="note">{`Reward to risk: ${tenths(fig.rewardToRiskTenths)} to 1.`}</T>
      ) : null}
      {fig.lossAtStopMicro !== null && fig.positionMicro !== null ? (
        <T tone={color.ink2} variant="note">
          {`At the stop, a ${microUsd(fig.positionMicro)} position loses ${microUsd(fig.lossAtStopMicro)} before fees.`}
        </T>
      ) : null}
      <T variant="meta">Both are measured from your entry price.</T>
      {factsFor('exit')}

      {/* Hard limits */}
      <SectionHead title="Hard limits" />
      <T tone={color.muted} variant="note">
        The app will not place a paper order past these two.
      </T>
      {num('maxLossPerTradeUsd', 'Loss limit at the stop, before fees', '$', '0.00', {
        computed: fig.maxLossPctTenths !== null ? `That is ${tenths(fig.maxLossPctTenths)}% of your capital.` : null,
        extra: pendingLossNote,
      })}
      {num('maxTradesPerDay', 'Most trades in a day', '', '0', {
        computed:
          fig.dayLossMicro !== null && fig.dayLossPctTenths !== null && plan.maxTradesPerDay !== null
            ? `${plan.maxTradesPerDay} × ${usd(plan.maxLossPerTradeUsd!)} = ${microUsd(fig.dayLossMicro)} (${tenths(fig.dayLossPctTenths)}% of capital) at the stop, before fees.`
            : null,
        extra: pendingTradesNote,
        helper: 'A day runs midnight to midnight, your time.',
      })}
      {factsFor('limits')}

      {/* When I trade */}
      <SectionHead title="When I trade" />
      <T variant="meta">{`Times are in your phone's time zone (${gmtLabel(tz)}).`}</T>
      {COIN_ORDER.map((a) => (
        <CoinBlock asset={a} form={form} key={a} onChange={(c) => set('coins', { ...form.coins, [a]: c })} />
      ))}
      {problems.coins ? (
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
          <Icon name="circle-alert" size={14} tone={color.down} />
          <T style={{ flex: 1 }} tone={color.down} variant="meta">
            {problems.coins}
          </T>
        </View>
      ) : null}

      {/* My rules */}
      <SectionHead title="My rules" />
      <T variant="meta">Short sentences you can answer yes or no to before a trade.</T>
      {form.rules.length === 0 ? (
        <T tone={color.muted} variant="body">
          No rules yet.
        </T>
      ) : null}
      {form.rules.map((r, i) => (
        <View key={r.id} style={{ alignItems: 'flex-start', flexDirection: 'row', gap: space[2] }}>
          <T style={{ paddingTop: 15, width: 18 }} variant="noteStrong">
            {String(i + 1)}
          </T>
          <Field
            accessibilityLabel={`Rule ${i + 1}`}
            autoFocus={focusRule === r.id}
            counterFrom={80}
            hideLabel
            label={`Rule ${i + 1}`}
            maxLength={MAX_RULE_CHARS}
            multiline
            onChangeText={(t) =>
              set(
                'rules',
                form.rules.map((x) => (x.id === r.id ? { ...x, text: t } : x)),
              )
            }
            placeholder="For example: I enter only after the hourly candle closes."
            style={{ flex: 1 }}
            value={r.text}
          />
          <IconButton
            disabled={i === 0}
            icon="arrow-up"
            label={`Move rule ${i + 1} up`}
            onPress={() => set('rules', swap(form.rules, i, i - 1))}
          />
          <IconButton
            disabled={i === form.rules.length - 1}
            icon="arrow-down"
            label={`Move rule ${i + 1} down`}
            onPress={() => set('rules', swap(form.rules, i, i + 1))}
          />
          <IconButton
            icon="x"
            label={`Delete rule ${i + 1}`}
            onPress={() =>
              set(
                'rules',
                form.rules.filter((x) => x.id !== r.id),
              )
            }
          />
        </View>
      ))}
      <View style={{ alignItems: 'flex-start', gap: space[2] }}>
        <Button
          disabled={form.rules.length >= MAX_RULES}
          icon="plus"
          label="Add a rule"
          onPress={() => {
            const id = newRuleId()
            setFocusRule(id)
            set('rules', [...form.rules, { id, text: '' }])
          }}
          variant="secondary"
        />
        {form.rules.length >= MAX_RULES ? <T variant="meta">10 rules is the most. Fewer is easier to keep.</T> : null}
      </View>

      {/* Foot */}
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ paddingTop: 1 }}>
          <Icon name="info" size={20} tone={color.ink} />
        </View>
        <T style={{ flex: 1 }} variant="note">
          Paper trades stay 1×, long only. Leverage, margin mode and market describe your own trading; the app does not
          apply them.
        </T>
      </View>
      <T variant="meta">Saved on this phone only. Nothing here is sent to our server.</T>
    </Screen>
  )
}

function swap<T>(list: T[], i: number, j: number): T[] {
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j]!, next[i]!]
  return next
}

function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'arrow-up' | 'arrow-down' | 'x'
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={2}
      onPress={onPress}
      style={{ alignItems: 'center', height: 48, justifyContent: 'center', width: 44 }}
    >
      <Icon name={icon} size={20} tone={disabled ? color.lineStrong : color.ink} />
    </Pressable>
  )
}

function CoinBlock({
  asset,
  form,
  onChange,
}: {
  asset: AssetId
  form: PlanForm
  onChange: (c: PlanForm['coins'][AssetId]) => void
}) {
  const c = form.coins[asset]
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[4], minHeight: 56 }}>
        <CoinMark asset={asset} size={32} />
        <T style={{ flex: 1 }} variant="bodyStrong">
          {COIN_NAME[asset]}
        </T>
        <Switch
          accessibilityLabel={`${COIN_NAME[asset]}, in my plan`}
          onValueChange={(on) => onChange({ ...c, on })}
          thumbColor={c.on ? color.brand : color.paper}
          trackColor={{ false: color.lineStrong, true: color.brandTint }}
          value={c.on}
        />
      </View>
      {c.on ? (
        <View style={{ gap: space[2], paddingLeft: 48 }}>
          <Segmented
            accessibilityLabel={`${COIN_NAME[asset]} market`}
            onChange={(market) => onChange({ ...c, market })}
            options={[
              { key: 'spot', label: 'Spot' },
              { key: 'perp', label: 'Perp' },
            ]}
            value={c.market}
          />
          <Segmented
            accessibilityLabel={`${COIN_NAME[asset]} hours`}
            onChange={(k) => onChange({ ...c, anyTime: k === 'any' })}
            options={[
              { key: 'any', label: 'Any time' },
              { key: 'set', label: 'Set hours' },
            ]}
            value={c.anyTime ? 'any' : 'set'}
          />
          {c.anyTime ? null : (
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <HourPicker
                label="From"
                name={`${COIN_NAME[asset]}, from`}
                onChange={(h) => onChange({ ...c, fromHour: h })}
                value={c.fromHour}
              />
              <HourPicker
                label="To"
                name={`${COIN_NAME[asset]}, to`}
                onChange={(h) => onChange({ ...c, toHour: h })}
                value={c.toHour}
              />
            </View>
          )}
        </View>
      ) : (
        <T style={{ paddingLeft: 48 }} variant="meta">
          Not in my plan.
        </T>
      )}
    </View>
  )
}

/** A whole hour, 00:00 to 23:00, from a list of 24 ((b).3 "When I trade"). */
function HourPicker({
  label,
  name,
  value,
  onChange,
}: {
  label: string
  name: string
  value: number
  onChange: (h: number) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T variant="noteStrong">{label}</T>
      <Pressable
        accessibilityLabel={`${name}, ${hourLabel(value)}`}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={{
          alignItems: 'center',
          backgroundColor: color.paperSunk,
          borderRadius: radius.sm,
          flexDirection: 'row',
          justifyContent: 'space-between',
          minHeight: 52,
          paddingHorizontal: space[4],
        }}
      >
        <T variant="body">{hourLabel(value)}</T>
        <Icon name="chevron-down" size={18} tone={color.lineStrong} />
      </Pressable>
      <Modal animationType="fade" onRequestClose={() => setOpen(false)} transparent visible={open}>
        <Pressable
          accessibilityLabel="Close"
          onPress={() => setOpen(false)}
          style={{ backgroundColor: 'rgba(11,42,34,0.4)', flex: 1, justifyContent: 'center', padding: space[8] }}
        >
          <View
            style={{
              backgroundColor: color.paper,
              borderRadius: radius.lg,
              maxHeight: '80%',
              paddingVertical: space[2],
            }}
          >
            <T style={{ paddingHorizontal: space[5], paddingVertical: space[3] }} variant="bodyStrong">
              {name}
            </T>
            <ScrollView>
              {Array.from({ length: 24 }, (_, h) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: h === value }}
                  key={h}
                  onPress={() => {
                    onChange(h)
                    setOpen(false)
                  }}
                  style={{
                    backgroundColor: h === value ? color.brandTint : 'transparent',
                    justifyContent: 'center',
                    minHeight: 48,
                    paddingHorizontal: space[5],
                  }}
                >
                  <T variant="body">{hourLabel(h)}</T>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  )
}
