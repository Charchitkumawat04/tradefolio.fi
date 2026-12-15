import { router } from 'expo-router'
import { usePreventRemove } from 'expo-router/react-navigation'
import { useMemo, useRef, useState } from 'react'
import {
  Alert,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  useWindowDimensions,
  View,
} from 'react-native'

import type { AssetId } from '@/features/local/local-store'
import { color, radius, space } from '@/theme/tokens'
import { CoinMark } from '@/ui/coin'
import { Field } from '@/ui/field'
import { Card } from '@/ui/card'
import {
  Button,
  FooterGlass,
  Icon,
  Notice,
  Screen,
  type ScrollHandle,
  SectionHead,
  Segmented,
} from '@/ui/primitives'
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
  planFooterMode,
  planProblems,
  type PlanField,
  PLAN_NEXT,
  savedLine,
  tenths,
  usd,
} from './plan'
import { currentPlan, savePlan, useDiscipline } from './store'
import { DiaryLocked } from './paywall'
import { WhenStoreReady } from './store-gate'
import { useDiaryAccess } from './use-access'
import { useNowSec } from './use-discipline'

// "My plan" (T-PD-01 P1, PLAN_DIARY.md part (b)). Stored on this phone only; each save keeps the previous version.

// T-PD-08 B10 (UXR cuts 02–05b, 12): spot's fixed 1× says itself; one line per mode, then the paper rule once.
const MODE_HELP: Record<MarginMode, string | null> = {
  cross: 'Cross: all available money backs every trade.',
  isolated: 'Isolated: each trade risks only its own margin.',
  spot: null,
}
const PAPER_RULE = 'Paper orders: 1× long only, regardless of mode, leverage or market.'

/** The form's order, for "the first thing that blocks a save" (T-PD-08 B5). */
const FIELD_ORDER: PlanField[] = [
  'capitalUsd',
  'availableUsd',
  'monthlyTargetPct',
  'leverage',
  'marginPerTradeUsd',
  'maxLossPerTradeUsd',
  'maxTradesPerDay',
  'stopLossPct',
  'takeProfitPct',
  'coins',
]

const FIELD_LABEL: Partial<Record<PlanField, string>> = {
  availableUsd: 'Available to trade',
  capitalUsd: 'Trading capital',
  coins: 'When I trade',
  leverage: 'Target leverage',
  marginPerTradeUsd: 'Margin per trade',
  maxLossPerTradeUsd: 'Loss limit at the stop',
  maxTradesPerDay: 'Most trades in a day',
  monthlyTargetPct: 'Monthly target',
  stopLossPct: 'Stop loss',
  takeProfitPct: 'Take profit',
}

const sameHour = (c: { on: boolean; anyTime: boolean; fromHour: number; toHour: number }) =>
  c.on && !c.anyTime && c.fromHour === c.toHour

const nowSec = () => Math.floor(Date.now() / 1000)
let ruleSeq = 0
const newRuleId = () => `r-${Date.now().toString(36)}-${(ruleSeq += 1)}`

export function PlanScreen() {
  const access = useDiaryAccess()
  if (access !== 'open') return <DiaryLocked access={access} />
  return (
    <WhenStoreReady>
      <PlanEditor />
    </WhenStoreReady>
  )
}

function PlanEditor() {
  const d = useDiscipline()
  const saved = currentPlan(d)
  const tz = deviceTz()
  const [form, setForm] = useState<PlanForm>(() => formFromPlan(saved?.plan ?? EMPTY_PLAN))
  const [touched, setTouched] = useState<Set<PlanField>>(new Set())
  const [focusRule, setFocusRule] = useState<string | null>(null)

  const plan = useMemo(() => planFromForm(form), [form])
  // A field whose text does not read as one number says why, ahead of the plan's own checks (T-PD-08 B1).
  const problems: Partial<Record<PlanField, string>> = { ...planProblems(plan), ...formProblems(form) }
  const facts = planFacts(plan)
  const fig = planFigures(plan)
  const dirty = !samePlan(saved?.plan ?? null, plan)
  // The first thing that stops a save, in the order the form shows it (T-PD-08 B5).
  const blocker = FIELD_ORDER.find((k) => problems[k])
  const canSave = dirty && blocker === undefined
  const mode = planFooterMode({ dirty, hasSaved: saved !== null && saved !== undefined })
  const now = useNowSec()
  const today = limitsForToday(d.versions, now, tz)
  // `now` ticks once a minute; the saved line reads the limits with the version just saved already in force.
  const afterSave = saved ? limitsForToday(d.versions, Math.max(now, saved.savedAt), tz) : null
  const scrollRef = useRef<ScrollHandle | null>(null)
  const pair = usePairBasis(150)
  const [ys, setYs] = useState<Partial<Record<PlanField, number>>>({})
  // T-PD-25: each part of the plan is a card. A field's position on the page is its card's plus its own inside it.
  const [tops, setTops] = useState<Partial<Record<PlanCard, number>>>({})
  const top = (c: PlanCard) => (e: LayoutChangeEvent) => {
    const y = e.nativeEvent.layout.y
    setTops((prev) => (prev[c] === y ? prev : { ...prev, [c]: y }))
  }
  const at =
    (...ks: PlanField[]) =>
    (e: LayoutChangeEvent) => {
      const y = e.nativeEvent.layout.y
      setYs((prev) =>
        ks.every((k) => prev[k] === y) ? prev : { ...prev, ...Object.fromEntries(ks.map((k) => [k, y])) },
      )
    }

  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => setForm((f) => ({ ...f, [k]: v }))
  const touch = (k: PlanField) => setTouched((t) => (t.has(k) ? t : new Set(t).add(k)))
  const err = (k: PlanField) => (touched.has(k) ? (problems[k] ?? null) : null)
  /** Shows every error and scrolls to the field that blocks the save. */
  const goTo = (k: PlanField) => {
    setTouched(new Set(FIELD_ORDER))
    const card = FIELD_CARD[k]
    const y = (card ? (tops[card] ?? 0) : 0) + (ys[k] ?? 0)
    scrollRef.current?.scrollTo({ animated: true, y: Math.max(0, y - space[3]) })
  }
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

  function onSave() {
    if (blocker) return goTo(blocker)
    if (!canSave) return
    // The saved plan becomes the current one, so the form is unchanged and the footer turns to the saved state.
    savePlan(plan, nowSec())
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
        <FooterGlass>
          {mode === 'next' && saved ? (
            // Founder finding: a saved, unchanged plan says so and offers the way on, instead of a grey Save button.
            // It lasts until a field is edited, which brings Save plan back.
            <>
              <View
                accessibilityLiveRegion="polite"
                style={{ backgroundColor: color.brandTint, borderRadius: radius.md, padding: space[3] }}
              >
                <T variant="note">
                  {savedLine(
                    {
                      pendingLoss: afterSave?.pendingLoss ?? null,
                      pendingTrades: afterSave?.pendingTrades ?? null,
                      version: saved.version,
                    },
                    { loss: afterSave?.maxLossPerTradeUsd ?? 0, trades: afterSave?.maxTradesPerDay ?? 0 },
                  )}
                </T>
              </View>
              <Button
                label={PLAN_NEXT.primary.label}
                onPress={() => router.navigate(PLAN_NEXT.primary.href)}
                size="large"
              />
              <Button
                label={PLAN_NEXT.secondary.label}
                onPress={() => router.dismissTo(PLAN_NEXT.secondary.href)}
                variant="secondary"
              />
            </>
          ) : (
            // Save names the first thing that blocks it and goes there (T-PD-08 B5, UXR P2.1).
            <Button disabled={!canSave && !blocker} label="Save plan" onPress={onSave} size="large" />
          )}
          {mode === 'save' && blocker ? (
            <Pressable
              accessibilityHint="Goes to the field"
              accessibilityRole="button"
              onPress={() => goTo(blocker)}
              style={{ alignItems: 'center', justifyContent: 'center', minHeight: 48 }}
            >
              <T style={{ textAlign: 'center', textDecorationLine: 'underline' }} tone={color.ink} variant="meta">
                {`To save: ${FIELD_LABEL[blocker]}. ${problems[blocker]}`}
              </T>
            </Pressable>
          ) : null}
        </FooterGlass>
      }
      gap={space[4]}
      scrollRef={scrollRef}
    >
      {/* Capital */}
      <View onLayout={top('capital')}>
        <Card gap={space[4]}>
      <SectionHead title="Capital" />
      <View onLayout={at('capitalUsd')}>{num('capitalUsd', 'Trading capital (USD)', '$', '0.00')}</View>
      <View onLayout={at('availableUsd')}>
        {num('availableUsd', 'Available to trade', '$', '0.00', {
          computed:
            plan.availableUsd !== null && fig.reserveMicro !== null && fig.reservePctTenths !== null
              ? `Kept in reserve: ${microUsd(fig.reserveMicro)}, ${tenths(fig.reservePctTenths)}% of capital.`
              : null,
          helper: 'Empty means all of your capital.',
          optional: true,
        })}
      </View>
      <View onLayout={at('monthlyTargetPct')}>
        {num('monthlyTargetPct', 'Monthly target · optional, not checked', '%', '0.0', {
          accessibilityLabel: 'Monthly target, per cent. Optional, not checked.',
          computed: fig.monthlyTargetMicro !== null ? `${microUsd(fig.monthlyTargetMicro)}/month` : null,
        })}
      </View>

        </Card>
      </View>

      {/* Position */}
      <View onLayout={top('position')}>
        <Card gap={space[4]}>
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
        {MODE_HELP[form.marginMode] ? <T variant="meta">{MODE_HELP[form.marginMode]}</T> : null}
        <T variant="meta">{PAPER_RULE}</T>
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
        <View onLayout={at('leverage')}>{num('leverage', 'Target leverage', '×', '1')}</View>
      )}
      <View onLayout={at('marginPerTradeUsd')}>
        {num('marginPerTradeUsd', 'Margin per trade', '$', '0.00', {
          computed:
            fig.positionMicro !== null
              ? spot
                ? `Position size: ${microUsd(fig.positionMicro)}.`
                : `Position size: ${microUsd(fig.positionMicro)} (margin × leverage).`
              : null,
        })}
      </View>
      {factsFor('position')}

        </Card>
      </View>

      {/* Hard limits: required, so ahead of the optional exits (T-PD-08 B5, UXR P2.1). */}
      <View onLayout={top('limits')}>
        <Card gap={space[4]}>
      <SectionHead spoken="Hard limits. Paper orders past these are blocked." title="Hard limits · orders blocked" />
      <View onLayout={at('maxLossPerTradeUsd')}>
        {num('maxLossPerTradeUsd', 'Loss limit at the stop, before fees', '$', '0.00', {
          computed: fig.maxLossPctTenths !== null ? `${tenths(fig.maxLossPctTenths)}% of capital` : null,
          extra: pendingLossNote,
        })}
      </View>
      <View onLayout={at('maxTradesPerDay')}>
        {num('maxTradesPerDay', 'Most trades in a day', '', '0', {
          computed:
            fig.dayLossMicro !== null && fig.dayLossPctTenths !== null && plan.maxTradesPerDay !== null
              ? `${plan.maxTradesPerDay} × ${usd(plan.maxLossPerTradeUsd!)} = ${microUsd(fig.dayLossMicro)} (${tenths(fig.dayLossPctTenths)}% of capital) at the stop, before fees.`
              : null,
          extra: pendingTradesNote,
          helper: 'A day runs midnight to midnight, your time.',
        })}
      </View>
      {factsFor('limits')}

        </Card>
      </View>

      {/* Exit */}
      <View onLayout={top('exit')}>
        <Card gap={space[4]}>
      <SectionHead title="Exit (% from entry)" />
      {/* A pair that stacks when there is no room for both, at 360 dp or with larger text (T-PD-08 B7). */}
      <View
        onLayout={at('stopLossPct', 'takeProfitPct')}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}
      >
        <View style={{ flexBasis: pair, flexGrow: 1 }}>
          {num('stopLossPct', 'Stop loss', '%', '0.0', { optional: true })}
        </View>
        <View style={{ flexBasis: pair, flexGrow: 1 }}>
          {num('takeProfitPct', 'Take profit', '%', '0.0', { optional: true })}
        </View>
      </View>
      {fig.rewardToRiskTenths !== null ? (
        <T tone={color.ink2} variant="note">{`Reward to risk: ${tenths(fig.rewardToRiskTenths)} to 1.`}</T>
      ) : null}
      {fig.lossAtStopMicro !== null && fig.positionMicro !== null ? (
        <T tone={color.ink2} variant="note">
          {`At the stop, a ${microUsd(fig.positionMicro)} position loses ${microUsd(fig.lossAtStopMicro)} before fees.`}
        </T>
      ) : null}
      {factsFor('exit')}

        </Card>
      </View>

      {/* When I trade */}
      <View onLayout={top('when')}>
        <Card gap={space[4]}>
      <View onLayout={at('coins')}>
        <SectionHead title="When I trade" />
      </View>
      <T variant="meta">{`Hours · phone time (${gmtLabel(tz)})`}</T>
      {COIN_ORDER.map((a) => (
        <CoinBlock asset={a} form={form} key={a} onChange={(c) => set('coins', { ...form.coins, [a]: c })} />
      ))}
      {problems.coins && !COIN_ORDER.some((a) => sameHour(form.coins[a])) ? (
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
          <Icon name="circle-alert" size={14} tone={color.down} />
          <T style={{ flex: 1 }} tone={color.down} variant="meta">
            {problems.coins}
          </T>
        </View>
      ) : null}

        </Card>
      </View>

      {/* My rules */}
      <Card gap={space[4]}>
      <SectionHead title="My rules" />
      <T variant="meta">Yes/no rules</T>
      {/* The rule's text gets the full width; its actions sit below it (T-PD-08 B7, UXR P2.2). */}
      {form.rules.map((r, i) => (
        <View key={r.id} style={{ gap: 2 }}>
          <Field
            accessibilityLabel={`Rule ${i + 1}`}
            autoFocus={focusRule === r.id}
            counterFrom={80}
            grow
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
            value={r.text}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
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

      </Card>

      <T variant="meta">Saved on this phone only.</T>
    </Screen>
  )
}

/** T-PD-25: the cards of the plan form, and the card each field that can block a save sits in. */
type PlanCard = 'capital' | 'position' | 'limits' | 'exit' | 'when'
const FIELD_CARD: Partial<Record<PlanField, PlanCard>> = {
  availableUsd: 'capital',
  capitalUsd: 'capital',
  coins: 'when',
  leverage: 'position',
  marginPerTradeUsd: 'position',
  maxLossPerTradeUsd: 'limits',
  maxTradesPerDay: 'limits',
  monthlyTargetPct: 'capital',
  stopLossPct: 'exit',
  takeProfitPct: 'exit',
}

/**
 * The narrowest a field of a side-by-side pair may be, in dp, grown with the text size. Two fit on one row only when
 * both get at least this; otherwise the pair wraps to one per row (T-PD-08 B7, UXR P2.2).
 */
function usePairBasis(dp: number): number {
  const { fontScale } = useWindowDimensions()
  return Math.round(dp * Math.max(1, fontScale))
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
      onPress={onPress}
      style={{ alignItems: 'center', height: 48, justifyContent: 'center', width: 48 }}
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
  const pair = usePairBasis(130)
  return (
    <View style={{ gap: space[2] }}>
      {/* The whole row is one switch (T-PD-08 B6, UXR P2.3); the native Switch inside is only its picture. */}
      <Pressable
        accessibilityLabel={`${COIN_NAME[asset]}, in my plan`}
        accessibilityRole="switch"
        accessibilityState={{ checked: c.on }}
        onPress={() => onChange({ ...c, on: !c.on })}
        style={{ alignItems: 'center', flexDirection: 'row', gap: space[4], minHeight: 56 }}
      >
        <CoinMark asset={asset} size={32} />
        <T style={{ flex: 1 }} variant="bodyStrong">
          {COIN_NAME[asset]}
        </T>
        <View importantForAccessibility="no-hide-descendants" pointerEvents="none">
          <Switch
            thumbColor={c.on ? color.brand : color.paper}
            trackColor={{ false: color.lineStrong, true: color.brandTint }}
            value={c.on}
          />
        </View>
      </Pressable>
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
              <HourPicker
                basis={pair}
                label="From"
                name={`${COIN_NAME[asset]}, from`}
                onChange={(h) => onChange({ ...c, fromHour: h })}
                value={c.fromHour}
              />
              <HourPicker
                basis={pair}
                label="To"
                name={`${COIN_NAME[asset]}, to`}
                onChange={(h) => onChange({ ...c, toHour: h })}
                value={c.toHour}
              />
            </View>
          )}
          {/* The hours error sits on the coin it is about (T-PD-08 B5, UXR P2.1). */}
          {sameHour(c) ? (
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
              <Icon name="circle-alert" size={14} tone={color.down} />
              <T accessibilityLiveRegion="polite" style={{ flex: 1 }} tone={color.down} variant="meta">
                From and To are the same hour.
              </T>
            </View>
          ) : null}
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
  basis,
}: {
  label: string
  name: string
  value: number
  onChange: (h: number) => void
  /** Narrowest width before the pair stacks (usePairBasis). */
  basis: number
}) {
  const [open, setOpen] = useState(false)
  return (
    <View style={{ flexBasis: basis, flexGrow: 1, gap: 6 }}>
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
        {/* The backdrop closes on a tap but is not announced; the close button is its own labelled control (B6). */}
        <Pressable
          accessible={false}
          importantForAccessibility="no"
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
            <View style={{ alignItems: 'center', flexDirection: 'row', paddingLeft: space[5] }}>
              <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
                {name}
              </T>
              <Pressable
                accessibilityLabel={`Close ${name} without changing it`}
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={{ alignItems: 'center', height: 48, justifyContent: 'center', width: 48 }}
              >
                <Icon name="x" size={20} tone={color.ink} />
              </Pressable>
            </View>
            <ScrollView>
              {Array.from({ length: 24 }, (_, h) => (
                <Pressable
                  accessibilityLabel={`${name}, ${hourLabel(h)}`}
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
