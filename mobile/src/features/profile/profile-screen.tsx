import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Fragment } from 'react'
import { Alert, Linking, Switch, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'

import { SessionRow, SignInPanel, SignOutNotices } from '@/features/auth/sign-in-panel'
import { useSession } from '@/features/auth/session-store'
import { useSignOut } from '@/features/auth/use-auth'
import { API_URL } from '@/features/data/api'
import { ASSETS, clearLocal, setLocal, useLocal } from '@/features/local/local-store'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { color, radius } from '@/theme/tokens'
import { Gradient } from '@/ui/gradient'
import { walletRows, type WalletRowId } from '@/features/profile/profile-routes'
import { NOT_IN_BUILD, PROFILE_FEATURES } from '@/features/profile/roadmap'
import { Card, Chip, Divider, Eyebrow, type IconName, PageHeader, Row, Screen, SectionHead, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'
import packageJson from '../../../package.json'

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
      'Clear local data?',
      'This removes your preferences, challenge history and onboarding progress from this device and signs you out of tradefolio.fi. Your paper portfolio stays saved to your wallet address. A connected wallet stays connected until you disconnect it.',
      [
        { style: 'cancel', text: 'Cancel' },
        {
          onPress: () => {
            clearLocal()
            signOut.mutate()
            qc.clear()
            router.replace('/onboarding')
          },
          style: 'destructive',
          text: 'Clear',
        },
      ],
    )
  }

  return (
    <Screen
      header={
        <PageHeader
          kicker={wallet.account ? 'Wallet connected' : 'Guest · data stays on this device'}
          title="Profile"
        />
      }
    >
      {/* Wallet */}
      {wallet.account ? (
        <View style={{ gap: 10 }}>
          <WalletFeatureAccount account={wallet.account} disconnect={wallet.disconnect} />
          {/* Release: the read-only row only. The signing and network tools are development-only (profile-routes.ts). */}
          <Card style={{ gap: 0, paddingVertical: 6 }}>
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
          </Card>
          <SignInPanel
            hideSignOutNotice
            why="Sign in with your wallet to save paper trades to your address. It is optional; browsing works without it."
          />
        </View>
      ) : (
        <View style={{ borderRadius: radius.card, gap: 12, overflow: 'hidden', padding: 20 }}>
          <Gradient glow name="cta" radius={radius.card} />
          <T variant="title" tone="#fff">
            Connect a Solana wallet
            <T variant="serif" style={{ fontSize: 28 }} tone="#fff">
              {' '}
              when you want to.
            </T>
          </T>
          <T variant="body" tone={color.onDark}>
            Browsing and challenges work as a guest. A wallet is used to sign in and to save your paper trades. We never
            ask for a seed phrase, and signing in moves no funds.
          </T>
          <WalletUiConnectButton connect={wallet.connect} variant="light" />
          {networkRow ? (
            <T
              accessibilityRole="link"
              onPress={() => router.push(networkRow.href)}
              variant="small"
              style={{ textDecorationLine: 'underline' }}
              tone={color.onDarkSoft}
            >
              Network settings
            </T>
          ) : null}
        </View>
      )}

      {/* Who is signed in, and Sign out (moved here from Play, T-A5-12 item 23). Shown whenever there is a session, even if
          the wallet app is no longer connected. */}
      {session ? (
        <Card>
          <SessionRow />
        </Card>
      ) : null}

      {/* What happened to the session after the last sign-out (failed revoke, failed secure delete). Outside the wallet
          branch on purpose: signing out with no wallet connected leaves nothing else on screen to say it (T-A5-14 UX04). */}
      <SignOutNotices />

      {/* Preferences */}
      <SectionHead accent="settings" title="Your" />
      <Card>
        <T variant="bodyStrong">Assets on Discover</T>
        <T variant="small">Hourly markets with verified CoinGecko history. Keep at least one.</T>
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
      </Card>

      {PROFILE_FEATURES.futuresRow ? (
        <Card style={{ gap: 0, paddingVertical: 6 }}>
          <Row
            detail="Open perp positions in your wallet, read-only"
            icon="eye"
            label="Futures positions"
            onPress={() => router.push('/profile/futures')}
            right={<Tag label="View only" tone="grey" />}
          />
        </Card>
      ) : null}

      {/* Trading-app connections: ADR 0003 §6. Disabled, generic categories, no brand names or logos. */}
      {PROFILE_FEATURES.connectApps ? (
        <Card>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
            <T accessibilityRole="header" style={{ flex: 1 }} variant="bodyStrong">
              Connect your trading apps
            </T>
            <Tag label="Coming soon" tone="grey" />
          </View>
          <T variant="small">
            Later: a read-only import of your positions, to compare them with signals. Nothing can be connected yet.
          </T>
          <View accessibilityState={{ disabled: true }} style={{ gap: 0, opacity: 0.55 }}>
            <Row detail="Coming soon" icon="trending-up" label="Exchanges" />
            <Divider />
            <Row detail="Coming soon" icon="credit-card" label="Wallets" />
            <Divider />
            <Row detail="Coming soon" icon="briefcase" label="Brokers" />
          </View>
        </Card>
      ) : null}

      {/* The one place the not-working features are listed. */}
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        <Row
          detail="Signal alerts, futures view, connect apps, in-app swap"
          icon="route"
          label="Roadmap"
          onPress={() => router.push('/profile/roadmap')}
          right={<Tag label={NOT_IN_BUILD} tone="grey" />}
        />
      </Card>

      {/* Premium */}
      <Card tone="tint">
        <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
          <Eyebrow label="Premium intelligence" />
          <Tag label="Planned" />
        </View>
        <T variant="cardTitle">Deeper research, later.</T>
        <T variant="body">
          Proposed at $20/month for extra markets and research tools. Not released and not available to buy; discovery
          stays free.
        </T>
      </Card>

      {/* About */}
      <SectionHead accent="data" title="About the" />
      <Card style={{ gap: 0, paddingVertical: 6 }}>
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
          right={<T variant="micro">coingecko.com</T>}
        />
        <Divider />
        <Row
          detail="Charts, fonts, icons and libraries"
          icon="book-open"
          label="Licences"
          onPress={() => router.push('/profile/licences')}
        />
        <Divider />
        <Row
          detail="Preferences, challenge history, onboarding"
          icon="trash-2"
          label="Clear local data"
          onPress={confirmClear}
        />
      </Card>

      <T variant="micro" style={{ textAlign: 'center' }}>
        {`${Constants.expoConfig?.name ?? 'tradefolio.fi'} v${packageJson.version} · paper trading by default · server ${API_URL ? API_URL.replace(/^https?:\/\//, '') : 'not configured'}`}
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
        <T variant="small">{detail}</T>
      </View>
      <Switch
        accessibilityLabel={a11y}
        onValueChange={onChange}
        thumbColor={value ? color.brand : '#fff'}
        trackColor={{ false: color.grey100, true: color.brand300 }}
        value={value}
      />
    </View>
  )
}
