import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { bpToPct, usd } from '@/features/data/format'
import { useQuote } from '@/features/data/hooks'
import { type AssetId, setLocal } from '@/features/local/local-store'
import { ChallengeCard } from '@/features/play/challenge-card'
import { color, radius, space } from '@/theme/tokens'
import { Gradient } from '@/ui/gradient'
import { Button, Eyebrow, Icon, LiveDot } from '@/ui/primitives'
import { T } from '@/ui/text'

type Step = 'welcome' | 'challenge'

// V4 §9: optional welcome → one real historical challenge → Discover (T-A5-12 item 20 removed the "What do you follow?"
// step; all three assets are on by default and the choice lives in Profile). Skip is available on every step; no account
// or wallet is needed.
export function OnboardingScreen() {
  const insets = useSafeAreaInsets()
  const [step, setStep] = useState<Step>('welcome')
  const [revealed, setRevealed] = useState(false)

  function finish() {
    setLocal({ onboarded: true })
    router.replace('/discover')
  }

  const SkipLink = (
    <Pressable
      accessibilityHint="Goes straight to Discover"
      accessibilityLabel="Skip introduction"
      accessibilityRole="button"
      hitSlop={10}
      onPress={finish}
      style={{ justifyContent: 'center', minHeight: 44, paddingHorizontal: 6 }}
    >
      <T variant="bodyStrong" tone={step === 'welcome' ? '#fff' : color.ink}>
        Skip
      </T>
    </Pressable>
  )

  if (step === 'welcome') {
    return (
      <View style={{ backgroundColor: color.ink, flex: 1 }}>
        <Gradient glow name="welcome" />
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            gap: 20,
            paddingBottom: insets.bottom + 24,
            paddingHorizontal: space.gutter,
            paddingTop: insets.top + 8,
          }}
        >
          <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
            <Wordmark />
            {SkipLink}
          </View>
          <View style={{ flex: 1, gap: 18, paddingTop: 12 }}>
            <LivePrices />
            <Eyebrow dot label="Live signals · real history" onDark />
            <T
              accessibilityRole="header"
              variant="display"
              style={{ fontSize: 44, letterSpacing: -44 * 0.045, lineHeight: 46 }}
              tone="#fff"
            >
              Question every
              {'\n'}
              <T variant="serif" style={{ fontSize: 48, lineHeight: 52 }} tone="#fff">
                trading edge.
              </T>
            </T>
            <T variant="lead" tone={color.onDark}>
              Live signals for SOL, BTC and ETH, each shown with how the same rule did in history. Practise with paper
              trades; you decide what to do in your own apps.
            </T>
          </View>
          <View style={{ gap: 12 }}>
            <View style={{ backgroundColor: color.white, borderRadius: radius.pill }}>
              <Button
                icon="play"
                label="Try a real history challenge"
                onPress={() => setStep('challenge')}
                variant="light"
              />
            </View>
            {/* Plain small text, not a pill: it must not look like a button. */}
            <T variant="micro" style={{ paddingHorizontal: 8, textAlign: 'center' }} tone={color.onDark}>
              Paper trading by default. Optional spot swap from your own wallet is coming soon · Past results don&apos;t
              guarantee future results
            </T>
          </View>
        </ScrollView>
      </View>
    )
  }

  return (
    <View style={{ backgroundColor: color.white, flex: 1 }}>
      <Gradient name="page" style={{ bottom: undefined, height: 320 }} />
      <ScrollView
        contentContainerStyle={{
          gap: 16,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: space.gutter,
          paddingTop: insets.top + 8,
        }}
      >
        {/* One step left after the welcome, so no progress dots. "Skip" leaves onboarding; "Skip this one" is the card's. */}
        <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'flex-end' }}>{SkipLink}</View>
        <T accessibilityRole="header" variant="title">
          Up or down?
          <T variant="serif" style={{ fontSize: 30 }}>
            {' '}
            You decide.
          </T>
        </T>
        <T variant="body">
          A real moment from SOL&apos;s history. The next 24 hours stay hidden until you answer or skip.
        </T>
        <ChallengeCard chartHeight={190} onRevealed={() => setRevealed(true)} />
        {/* The assets default to all three; changing them lives in Profile. */}
        {revealed ? <Button icon="compass" label="Go to Discover" onPress={finish} variant="primary" /> : null}
      </ScrollView>
    </View>
  )
}

export function Wordmark({ onDark = true }: { onDark?: boolean }) {
  return (
    <View accessibilityLabel="tradefolio.fi" accessible style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
      <View
        style={{
          alignItems: 'center',
          borderRadius: 9,
          height: 30,
          justifyContent: 'center',
          overflow: 'hidden',
          width: 30,
        }}
      >
        <Gradient name="tile" radius={9} />
        <T variant="bodyStrong" style={{ fontSize: 15 }} tone="#fff">
          ↗
        </T>
      </View>
      <T variant="cardTitle" style={{ fontSize: 20, letterSpacing: -0.6 }} tone={onDark ? '#fff' : color.ink}>
        tradefolio
        <T
          variant="cardTitle"
          style={{ fontSize: 20, letterSpacing: -0.6 }}
          tone={onDark ? color.brand300 : color.brand600}
        >
          .fi
        </T>
      </T>
    </View>
  )
}

// Glass card with the three live CoinGecko quotes (real data, attributed), echoing the landing's floating cards.
function LivePrices() {
  return (
    <View
      style={{
        backgroundColor: 'rgba(255,255,255,0.10)',
        borderColor: 'rgba(255,255,255,0.18)',
        borderRadius: radius.cardSmall + 4,
        borderWidth: 1,
        gap: 10,
        marginBottom: 12,
        padding: 14,
      }}
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
        <LiveDot />
        <T variant="eyebrow" style={{ fontSize: 10.5 }} tone="#fff">
          Live prices
        </T>
      </View>
      {(['SOL', 'BTC', 'ETH'] as const).map((a) => (
        <QuoteLine asset={a} key={a} />
      ))}
      <T variant="micro" tone={color.onDarkSoft}>
        Data provided by CoinGecko
      </T>
    </View>
  )
}

function QuoteLine({ asset }: { asset: AssetId }) {
  const q = useQuote(`${asset}-USD-1H`)
  const bp = q.data?.change_24h_bp ?? null
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
      <T variant="bodyStrong" style={{ width: 44 }} tone="#fff">
        {asset}
      </T>
      <T variant="bodyStrong" style={{ flex: 1 }} tone="#fff">
        {q.data ? usd(q.data.price) : q.isError ? 'unavailable' : '…'}
      </T>
      {bp !== null ? (
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 3 }}>
          <Icon name={bp >= 0 ? 'arrow-up-right' : 'arrow-down-right'} size={13} tone={color.onDark} />
          <T variant="small" tone={color.onDark}>
            {`${bpToPct(bp)} 24h`}
          </T>
        </View>
      ) : null}
    </View>
  )
}
