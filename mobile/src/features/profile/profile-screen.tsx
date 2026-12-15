import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Fragment } from 'react'
import { Alert, Linking, Switch, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'

import { SessionRow, SignInPanel, SignOutNotices } from '@/features/auth/sign-in-panel'
import { useSession } from '@/features/auth/session-store'
import { useSignOut } from '@/features/auth/use-auth'
import { clearDiscipline } from '@/features/discipline/store'
import { clearSeenBlocks } from '@/features/discipline/summary-seen'
import { PAYWALL } from '@/features/discipline/use-access'
import { ASSETS, clearLocal, setLocal, useLocal } from '@/features/local/local-store'
import { PARADOX_ROW } from '@/features/onboarding/copy'
import { TOUR_ROW } from '@/features/tour/tour'
import { startTour } from '@/features/tour/tour-store'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { color, space } from '@/theme/tokens'
import { aboutLine } from '@/features/profile/about-line'
import { PaperJourneySection } from '@/features/capital/kill-switch-screen'
import { PlanAccessRow } from '@/features/subscription/paywall-offer'
import { walletRows, type WalletRowId } from '@/features/profile/profile-routes'
import { PROFILE_FEATURES, ROADMAP_ROW_DETAIL } from '@/features/profile/roadmap'
import { Card } from '@/ui/card'
import { AppBar, Chip, Divider, Row, Screen, Section, SectionHead, type IconName } from '@/ui/primitives'
import { T } from '@/ui/text'

const WALLET_ROW_ICON: Record<WalletRowId, IconName> = {
  activity: 'list',
  cluster: 'server',
  'wallet-actions': 'pen-line',
}
export function ProfileScreen() {
  // Only present in development builds (profile-routes.ts); null in release.
  const networkRow = walletRows(__DEV__).find((r) => r.id === 'cluster')
  const wallet = useMobileWallet()
  const local = useLocal()
  const qc = useQueryClient()
  const session = useSession()
  const signOut = useSignOut()

  function toggleAsset(a: (typeof ASSETS)[number]) {
    const has = local.assets.includes(a)
    const next = has ? local.assets.filter((x) => x !== a) : [...local.assets, a]
    if (next.length) setLocal({ assets: ASSETS.filter((x) => next.includes(x)) })
  }

  function confirmClear() {
    Alert.alert(
      // T-PD-08 B9: the loss first; the T-PD-07 A11 facts kept.
      'Delete local data?',
      "Deletes this phone's plan and diary permanently. Also clears preferences, lesson progress and onboarding and signs you out of tradefolio.fi. Your paper portfolio stays saved to your address. Your wallet stays connected. It does not cancel remaining paid access or erase journey numbers and final figures linked to your wallet.",
      [
        { style: 'cancel', text: 'Cancel' },
        {
          onPress: () => {
            clearLocal()
            clearDiscipline()
            clearSeenBlocks()
            signOut.mutate()
            qc.clear()
            router.replace('/welcome')
          },
          style: 'destructive',
          text: 'Delete local data',
        },
      ],
    )
  }

  return (
    // T-PD-23: Profile has no item on the bar; it opens from the green button on each tab's root, so its own root shows
    // a back button and no profile button. T-PD-25: the title row floats; the account card comes first, then grouped
    // cards (each `Section` is a card).
    <Screen floating={<AppBar back profile={false} title="Profile" />}>
      {/* Wallet: the account card at the top. */}
      {wallet.account ? (
        <View style={{ gap: space[3] }}>
          <WalletFeatureAccount account={wallet.account} disconnect={wallet.disconnect} />
          {/* Release: the read-only row only. The signing and network tools are development-only (profile-routes.ts). */}
          <Section style={{ gap: 0, paddingVertical: 6 }}>
            {walletRows(__DEV__).map((row, i) => (
              <Fragment key={row.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  detail={row.detail}
                  icon={WALLET_ROW_ICON[row.id]}
                  label={row.label}
                  onPress={() => router.push(row.href)}
                />
              </Fragment>
            ))}
          </Section>
          <SignInPanel
            hideSignOutNotice
            why="Sign in for your paper portfolio or the plan and diary. Browse signals and lessons without signing in."
          />
        </View>
      ) : (
        <Card gap={space[3]} style={{ padding: space[5] }}>
          <T accessibilityRole="header" tone={color.ink} variant="lead">
            Connect a Solana wallet when you want to.
          </T>
          <T variant="body" tone={color.ink}>
            A wallet saves your paper trades, sets your paper capital and pays for the plan and diary if you choose
            them. No seed phrase, and signing in moves no funds.
          </T>
          <WalletUiConnectButton connect={wallet.connect} variant="secondary" />
          {networkRow ? (
            <T
              accessibilityRole="link"
              onPress={() => router.push(networkRow.href)}
              variant="meta"
              style={{ textDecorationLine: 'underline' }}
              tone={color.muted}
            >
              Network settings
            </T>
          ) : null}
        </Card>
      )}

      {/* Who is signed in, and Sign out (moved here from Play, T-A5-12 item 23). Shown whenever there is a session, even if
          the wallet app is no longer connected. */}
      {session ? (
        <Section>
          <SessionRow />
        </Section>
      ) : null}

      {/* What happened to the session after the last sign-out (failed revoke, failed secure delete). Outside the wallet
          branch on purpose: signing out with no wallet connected leaves nothing else on screen to say it (T-A5-14 UX04). */}
      <SignOutNotices />

      {/* Preferences */}
      <SectionHead accent="settings" title="Your" />
      <Section>
        <T variant="bodyStrong">Assets on Discover</T>
        <T variant="meta">Hourly CoinGecko markets; keep at least one.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ASSETS.map((a) => (
            <Chip
              accessibilityLabel={`${a}, ${local.assets.includes(a) ? 'shown' : 'hidden'}`}
              key={a}
              label={`${local.assets.includes(a) ? '✓ ' : ''}${a} / USD`}
              onPress={() => toggleAsset(a)}
              selected={local.assets.includes(a)}
            />
          ))}
        </View>
        {/* Not working in this build, so not shown (T-A5-12 item 24). The code stays; PROFILE_FEATURES switches it back on. */}
        {PROFILE_FEATURES.notifications ? (
          <>
            <Divider />
            <ToggleRow
              a11y="Signal notifications, opt-in"
              detail="Opt-in. Not active in this build: nothing is scheduled or sent yet."
              label="Signal notifications"
              onChange={(v) => setLocal({ remindersOptIn: v })}
              value={local.remindersOptIn}
            />
            {local.remindersOptIn ? (
              <ToggleRow
                a11y="Only evidence-qualified signals"
                detail="Off includes every rule trigger, with its grade. No sounds or countdowns by default."
                label="Only evidence-qualified"
                onChange={(v) => setLocal({ notifyQualifiedOnly: v })}
                value={local.notifyQualifiedOnly}
              />
            ) : null}
          </>
        ) : null}
      </Section>

      {PROFILE_FEATURES.futuresRow ? (
        <Section style={{ gap: 0, paddingVertical: 6 }}>
          <Row
            detail="Open perp positions in your wallet, read-only"
            icon="eye"
            label="Futures positions"
            onPress={() => router.push('/profile/futures')}
            right={<T variant="meta">View only</T>}
          />
        </Section>
      ) : null}

      {/* Trading-app connections: ADR 0003 §6. Disabled, generic categories, no brand names or logos. */}
      {PROFILE_FEATURES.connectApps ? (
        <Section>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
            <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
              Connect your trading apps
            </T>
            <T variant="meta">Coming soon</T>
          </View>
          <T variant="meta">
            Later: a read-only import of your positions, to compare them with signals. Nothing can be connected yet.
          </T>
          <View accessibilityState={{ disabled: true }} style={{ gap: 0, opacity: 0.55 }}>
            <Row detail="Coming soon" icon="trending-up" label="Exchanges" />
            <Divider />
            <Row detail="Coming soon" icon="credit-card" label="Wallets" />
            <Divider />
            <Row detail="Coming soon" icon="briefcase" label="Brokers" />
          </View>
        </Section>
      ) : null}

      {/* What works now, and the one place the not-working features are listed. */}
      <Section style={{ gap: 0, paddingVertical: 6 }}>
        <Row
          detail={ROADMAP_ROW_DETAIL}
          icon="route"
          label="Roadmap"
          onPress={() => router.push('/profile/roadmap')}
        />
      </Section>

      {/* About */}
      <SectionHead accent="data" title="About the" />
      <Section style={{ gap: 0, paddingVertical: 6 }}>
        {/* T-PD-19: replay the mascot onboarding. */}
        <Row icon="circle-play" label={PARADOX_ROW} onPress={() => router.push('/welcome?replay=1')} />
        <Divider />
        {/* T-PD-31: replay the first-run tour. Its first callout brings Discover to the front. */}
        <Row icon="compass" label={TOUR_ROW} onPress={startTour} />
        <Divider />
        <Row
          detail="How setups are tested, and what we don't claim"
          icon="book-open"
          label="Methodology & limitations"
          onPress={() => router.push('/profile/methodology')}
        />
        <Divider />
        <Row
          detail="Market data provided by CoinGecko"
          icon="database"
          label="Data attribution"
          onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')}
          right={<T variant="meta">coingecko.com</T>}
        />
        <Divider />
        <Row
          detail="Charts, fonts, icons and libraries"
          icon="book-open"
          label="Licences"
          onPress={() => router.push('/profile/licences')}
        />
        {/* T-PD-10: with the diary paywall off, no route to payment. */}
        {PAYWALL ? <PlanAccessRow onNotActive={() => router.push('/diary')} /> : null}
        <Divider />
        <Row
          detail="Plan, diary, preferences, lessons, onboarding"
          icon="trash-2"
          label="Delete local data"
          onPress={confirmClear}
        />
      </Section>

      <PaperJourneySection />

      <T variant="meta" style={{ textAlign: 'center' }}>
        {/* T-PD-31: the launcher name is "Trade Folio" (app.json); in the app the product is still tradefolio.fi. */}
        {aboutLine('tradefolio.fi', Constants.expoConfig?.version)}
      </T>
    </Screen>
  )
}

function ToggleRow({
  label,
  detail,
  value,
  onChange,
  a11y,
}: {
  label: string
  detail: string
  value: boolean
  onChange: (v: boolean) => void
  a11y: string
}) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 48 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{label}</T>
        <T variant="meta">{detail}</T>
      </View>
      <Switch
        accessibilityLabel={a11y}
        onValueChange={onChange}
        thumbColor={value ? color.brand : color.paper}
        trackColor={{ false: color.lineStrong, true: color.brandTint }}
        value={value}
      />
    </View>
  )
}
