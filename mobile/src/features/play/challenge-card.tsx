import { useMemo, useState } from 'react'
import { View } from 'react-native'

import { CandleChart } from '@/features/charts/candle-chart'
import { ApiError, type Candle, type ChallengeReveal, type Choice } from '@/features/data/api'
import { pct, utcDate, utcShort, utcTime } from '@/features/data/format'
import { newAttemptId, useNextChallenge, useReveal } from '@/features/data/hooks'
import { getLocal, setLocal, useLocal } from '@/features/local/local-store'
import { color, radius } from '@/theme/tokens'
import { Attribution, Button, Card, Icon, type IconName, Notice, Skeleton, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

// Historical challenge (V4 §9 Play): real completed history, future withheld by the API until reveal,
// neutral up / down / skip, no stakes, no points, no streaks.
export function ChallengeCard({
  onRevealed,
  chartHeight = 200,
  allowSkip = true,
}: {
  onRevealed?: (r: ChallengeReveal) => void
  chartHeight?: number
  /** Onboarding has its own Skip, so it hides this one (T-DT-05 A-18). */
  allowSkip?: boolean
}) {
  const { seenChallenges } = useLocal()
  // Freeze the exclude list for the life of the current challenge so marking it seen doesn't refetch.
  const [exclude, setExclude] = useState(() => getLocal().seenChallenges)
  const challenge = useNextChallenge(exclude)
  const reveal = useReveal()
  const [attemptId, setAttemptId] = useState(newAttemptId)
  const [result, setResult] = useState<ChallengeReveal | null>(null)

  const c = challenge.data
  const pair = c ? c.market_id.split('-').slice(0, 2).join(' / ') : 'SOL / USD'

  const visible: Candle[] = useMemo(() => {
    if (!c) return []
    if (!result) return c.candles
    // After reveal the real cut-off time is known: map relative offsets onto it.
    return c.candles.map((k) => ({
      ...k,
      close_ts: k.close_ts + result.cutoff_ts,
      open_ts: k.open_ts + result.cutoff_ts,
    }))
  }, [c, result])

  async function choose(choice: Choice) {
    if (!c) return
    try {
      const r = await reveal.mutateAsync({ attemptId, choice, id: c.id })
      setResult(r)
      setLocal({ seenChallenges: [...seenChallenges.filter((s) => s !== c.id), c.id].slice(-200) })
      onRevealed?.(r)
    } catch {
      // error surfaced below; same attempt id is reused on retry (idempotent per contract)
    }
  }

  function next() {
    setResult(null)
    setAttemptId(newAttemptId())
    reveal.reset()
    setExclude(getLocal().seenChallenges)
  }

  if (challenge.isLoading) {
    return (
      <Card>
        <Skeleton height={18} style={{ width: 160 }} />
        <Skeleton height={48} />
        <Skeleton height={chartHeight} />
      </Card>
    )
  }

  if (challenge.isError) {
    const noneLeft = challenge.error instanceof ApiError && challenge.error.status === 404
    return (
      <Notice
        action={
          noneLeft ? (
            <Button
              icon="rotate-ccw"
              label="Start over"
              onPress={() => {
                setLocal({ seenChallenges: [] })
                setExclude([])
              }}
              variant="light"
            />
          ) : (
            <Button icon="refresh-cw" label="Retry" onPress={() => void challenge.refetch()} variant="light" />
          )
        }
        body={
          noneLeft
            ? 'You have seen every challenge in the current set.'
            : 'Could not load a challenge. You may be offline or the server is not running.'
        }
        icon={noneLeft ? 'circle-check' : 'wifi-off'}
        title={noneLeft ? 'No challenge left' : 'Challenge unavailable'}
        tone={noneLeft ? 'neutral' : 'danger'}
      />
    )
  }

  if (!c) return null
  const contextItems = (c.context ?? []).filter((x) => x.label.toLowerCase() !== 'time axis')

  return (
    <Card style={{ gap: 14 }}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          justifyContent: 'space-between',
        }}
      >
        <T variant="eyebrow" style={{ fontSize: 10.5 }} tone={color.inkMuted}>
          {result ? `${pair} · 1h · cut-off ${utcDate(result.cutoff_ts)}` : `${pair} · 1h · date hidden`}
        </T>
        <Tag label="Real history" tone="mint" />
      </View>
      <T accessibilityRole="header" variant="cardTitle" style={{ fontSize: 21, lineHeight: 26 }}>
        {c.question}
      </T>

      <CandleChart
        accessibilityLabel={
          result
            ? `Chart revealed: ${c.candles.length} hourly candles before the cut-off and ${result.future_candles.length} after. Price moved ${pct(result.change_pct)}.`
            : `Chart of the ${c.candles.length} hours before the cut-off. The next ${c.horizon_bars} hours are hidden until you answer.`
        }
        candles={visible}
        future={result?.future_candles ?? []}
        height={chartHeight}
        hiddenBars={c.horizon_bars}
        xLabel={(k, i) => {
          if (result) return utcShort(k.close_ts).split(' ').slice(0, 2).join(' ')
          if (i === c.candles.length - 1) return 'cut-off'
          return `${Math.round(k.close_ts / 3600)}h`
        }}
      />

      {contextItems.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {contextItems.map((x) => (
            <Tag key={x.label} label={`${x.label}: ${x.value}`} tone="grey" />
          ))}
        </View>
      ) : null}

      {!result ? (
        <>
          <T variant="small">
            {`Up means the close ${c.horizon_bars} h after the cut-off is higher than the cut-off close; down means lower. A flat result isn't scored. No stakes, no points.`}
          </T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              disabled={reveal.isPending}
              icon="arrow-up-right"
              label="Up"
              onPress={() => void choose('UP')}
              style={{ flex: 1 }}
              variant="primary"
            />
            <Button
              disabled={reveal.isPending}
              icon="arrow-down-right"
              label="Down"
              onPress={() => void choose('DOWN')}
              style={{ flex: 1 }}
              variant="dark"
            />
          </View>
          {allowSkip ? (
            <Button
              disabled={reveal.isPending}
              icon="skip-forward"
              label="Skip this one"
              loading={reveal.isPending}
              onPress={() => void choose('SKIP')}
              variant="ghost"
            />
          ) : null}
          {reveal.isError ? (
            <Notice
              body="Your answer was not recorded. Try again."
              icon="triangle-alert"
              title="Reveal failed"
              tone="danger"
            />
          ) : null}
        </>
      ) : (
        <RevealPanel onNext={next} pair={pair} result={result} />
      )}
    </Card>
  )
}

function RevealPanel({ result, pair, onNext }: { result: ChallengeReveal; pair: string; onNext: () => void }) {
  const cfg: Record<ChallengeReveal['result'], { icon: IconName; title: string; bg: string; fg: string }> = {
    CORRECT: { bg: color.mint100, fg: color.brand, icon: 'circle-check', title: 'Your read matched what happened' },
    FLAT_NO_SCORE: { bg: color.grey50, fg: color.inkMuted, icon: 'circle-minus', title: 'Flat: not scored' },
    INCORRECT: { bg: color.coralTint, fg: color.coralInk, icon: 'circle-x', title: 'The market went the other way' },
    SKIPPED: { bg: color.grey50, fg: color.inkMuted, icon: 'skip-forward', title: 'Skipped. Here is what happened' },
  }
  const r = cfg[result.result]
  const actualWord = result.actual === 'UP' ? 'higher' : result.actual === 'DOWN' ? 'lower' : 'flat'
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: r.bg,
          borderRadius: radius.cardSmall,
          flexDirection: 'row',
          gap: 10,
          padding: 12,
        }}
      >
        <Icon name={r.icon} size={20} tone={r.fg} />
        <View style={{ flex: 1 }}>
          <T variant="bodyStrong" tone={r.fg}>
            {r.title}
          </T>
          <T variant="small" tone={color.ink}>
            {`${pair} closed ${actualWord}: ${pct(result.change_pct)} over the next ${result.future_candles.length} h. You chose ${result.choice.toLowerCase()}.`}
          </T>
        </View>
      </View>
      <T variant="small">{`Cut-off: ${utcDate(result.cutoff_ts)}, ${utcTime(result.cutoff_ts)}`}</T>
      <View style={{ gap: 6 }}>
        {result.explanation.map((e) => (
          <View key={e} style={{ flexDirection: 'row', gap: 8 }}>
            <T variant="small" tone={color.brand}>
              •
            </T>
            <T variant="small" style={{ flex: 1 }} tone={color.ink}>
              {e}
            </T>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <T variant="small" tone={color.brand}>
            •
          </T>
          <T variant="small" style={{ flex: 1 }}>
            One past case says little about the next one. The same picture has led both ways before.
          </T>
        </View>
      </View>
      <Attribution text={result.source.attribution} url={result.source.attribution_url} />
      <Button icon="arrow-right" label="Next challenge" onPress={onNext} variant="light" />
    </View>
  )
}
