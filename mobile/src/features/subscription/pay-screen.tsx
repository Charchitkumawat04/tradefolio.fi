// The pay screen (PLAN_DIARY.md (e).2 to (e).4). Everything on it comes from the backend's payment instructions, checked
// against the app's pins, and from the wallet. Once a payment may have been sent, the pay button never shows again until
// the backend has settled it: "Check again" only asks about the same signature.

import { router } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'

import { SignInPanel, useSignedIn } from '@/features/auth/sign-in-panel'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ShowAgain } from '@/features/capital/wallet-flow'
import { ApiError } from '@/features/data/api'
import { utcDate } from '@/features/data/format'
import { KeyValue, shortAddress, TransactionRow } from '@/features/capital/ui'
import { useOnMainnet } from '@/features/capital/use-capital'
import { color, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Banner, Button, Notice, PinnedFooter, Screen, Skeleton } from '@/ui/primitives'
import { T } from '@/ui/text'

import { PaymentStopped, type PaymentInstructions } from './instructions'
import { depositLine, payBlockers, payStep, payView, type PayAction } from './pay-copy'
import { AlreadyPaid } from './intent'
import { usdcText, usePayBalances, usePayFlow, usePayInstructions, useSubscription } from './use-subscription'

export function PayScreen({ hasPlan = false, onContinue }: { hasPlan?: boolean; onContinue?: () => void }) {
  const { session, signedIn } = useSignedIn()
  const flow = usePayFlow()
  const subscription = useSubscription()
  const prepareRenewed = flow.prepareError instanceof ShowAgain
  const view = payView(
    { ...flow, prepareFailed: flow.prepareError !== null, prepareRenewed },
    { hasPlan, price: '', to: '', until: '' },
  )
  const instructions = usePayInstructions(signedIn && view.form)

  // T-PD-10 F6: no effect forgets a refusal. Its record and signature stay until "Remove from this phone".

  if (!signedIn || !session) {
    return (
      <Screen>
        <SignInPanel why="Access goes with the wallet that pays, so sign in first." />
      </Screen>
    )
  }

  const i = instructions.data ?? null
  const price = i?.priceText ?? (flow.pending?.payment ? `${flow.pending.payment.amountDisplay.replace(/\.00$/, '')} USDC` : '')
  const to = i ? shortAddress(i.recipient) : flow.pending?.payment ? shortAddress(flow.pending.payment.recipient) : ''
  const until =
    (flow.result?.until ?? subscription.data?.until) != null ? utcDate((flow.result?.until ?? subscription.data?.until) as number) : ''
  const v = payView({ ...flow, prepareFailed: flow.prepareError !== null, prepareRenewed }, { hasPlan, price, to, until })

  const act = (a: PayAction) => {
    const step = payStep(a)
    if (step === 'review') {
      // T-PD-14 P1.2 (and T-PD-10 F5): fresh instructions, shown on the review form; the user pays from what is shown,
      // through its mainnet, balance and deposit checks. Never a direct pay from here.
      void instructions.refetch().then(() => flow.forget())
    } else if (step === 'check-again') flow.checkAgain()
    else if (step === 'forget') flow.forget()
    else if (step === 'clear-unreadable') flow.clearUnreadable()
    else if (step === 'dismiss-refused') flow.dismissRefused()
    else if (step === 'leave') {
      flow.forget()
      router.back()
    } else if (step === 'continue') {
      flow.forget()
      if (onContinue) onContinue()
      else router.back()
    }
  }

  if (!v.form) {
    return (
      <Screen>
        {/* T-PD-25: the payment's state is one card; its actions follow. */}
        <Card gap={space[3]}>
          <T accessibilityLiveRegion="polite" accessibilityRole="header" variant="claim">
            {v.title}
          </T>
          <T variant="body">{v.body}</T>
          {v.spinner ? <ActivityIndicator color={color.brand} style={{ alignSelf: 'flex-start' }} /> : null}
          {v.signature && flow.signature ? <TransactionRow signature={flow.signature} /> : null}
        </Card>
        <View style={{ gap: space[2] }}>
          {v.primary ? <Button label={v.primary.label} onPress={() => act(v.primary!.action)} /> : null}
          {v.secondary ? (
            <Button label={v.secondary.label} onPress={() => act(v.secondary!.action)} variant="secondary" />
          ) : null}
          {v.text ? <Button label={v.text.label} onPress={() => act(v.text!.action)} variant="text" /> : null}
        </View>
      </Screen>
    )
  }

  return (
    <Screen>
      <PayForm
        flowBusy={flow.status === 'preparing'}
        instructions={i}
        loadError={instructions.error}
        loading={instructions.isLoading}
        onPay={(x) => flow.pay(x)}
        onRetry={() => void instructions.refetch()}
        wallet={session.address}
      />
    </Screen>
  )
}

function PayForm({
  instructions: i,
  loading,
  loadError,
  onRetry,
  onPay,
  wallet,
  flowBusy,
}: {
  instructions: PaymentInstructions | null
  loading: boolean
  loadError: unknown
  onRetry: () => void
  onPay: (i: PaymentInstructions) => void
  wallet: string
  flowBusy: boolean
}) {
  const { cluster } = useAppCluster()
  const onMainnet = useOnMainnet()
  const balances = usePayBalances(wallet, i ?? undefined)

  if (loading) {
    return (
      <View style={{ gap: space[3] }}>
        <Skeleton height={36} />
        <Skeleton height={180} />
      </View>
    )
  }
  if (loadError instanceof AlreadyPaid) {
    return <Notice body="This payment is already recorded. Your access follows it." icon="info" title="Already paid" />
  }
  if (loadError instanceof PaymentStopped) {
    return (
      <Banner
        body="The payment details from our server did not match what this app accepts, so nothing was built or sent. Try again later."
        kind="error"
        title="Payment stopped"
      />
    )
  }
  if (loadError instanceof ApiError && loadError.code === 'PAYMENTS_NOT_OPEN') {
    return <Notice icon="info" title="Payments are unavailable right now." />
  }
  if (loadError || !i) {
    return (
      <Banner
        action={<Button label="Try again" onPress={onRetry} variant="text" />}
        body="Check your connection. Nothing was charged."
        kind="error"
        title="Could not load the price"
      />
    )
  }

  const b = balances.data
  const blockers = b
    ? payBlockers({
        amount: i.amount,
        depositLamports: b.depositLamports,
        lamports: b.lamports,
        needLamports: b.needLamports,
        price: i.priceText,
        usdc: b.usdc,
        usdcText: b.usdc !== null ? usdcText(b.usdc) : null,
      })
    : null
  const unreadable = balances.isError || blockers?.unreadable === true
  const deposit = b ? depositLine(b.depositLamports) : null
  const canPay = onMainnet && !!blockers && !unreadable && !blockers.usdc && !blockers.sol && !flowBusy

  return (
    <>
      <View style={{ gap: space[1] }}>
        <T variant="figure">{i.priceText}</T>
        <T tone={color.ink2} variant="note">
          One payment. 30 days. No automatic renewal.
        </T>
      </View>
      <Card gap={0}>
        <KeyValue k="You get" v="My plan, the check and the diary for 30 days" />
        <KeyValue k="To" v={`tradefolio.fi · ${shortAddress(i.recipient)}`} />
        <KeyValue k="From" v={`Your wallet · ${shortAddress(wallet)}`} />
        <KeyValue k="Network" v={onMainnet ? 'Solana' : cluster.label} />
        <KeyValue k="Network fee" v="Set by Solana, paid in SOL" />
        {deposit ? <KeyValue k={deposit.k} v={deposit.v} /> : null}
        <KeyValue k="Renewal" v="None" />
        <KeyValue
          k="Your USDC"
          v={b?.usdc != null ? usdcText(b.usdc) : balances.isLoading ? <Skeleton height={18} style={{ width: 96 }} /> : '—'}
        />
      </Card>
      <T selectable variant="meta">{`To, in full: ${i.recipient}`}</T>
      <T variant="note">
        You approve this one payment in your wallet. The app cannot take anything else, and tradefolio.fi never asks for a
        seed phrase.
      </T>
      <T variant="meta">
        Access starts when Solana has made the payment final and lasts 30 days. It goes with this wallet. Your plan and
        diary stay on this phone.
      </T>
      {!onMainnet ? (
        <Banner body="Payments are made on Solana mainnet. Switch the app to mainnet first." kind="warning" title="Not on mainnet" />
      ) : null}
      {unreadable ? (
        <Banner
          action={<Button label="Try again" onPress={() => void balances.refetch()} variant="text" />}
          kind="warning"
          title="Could not read your balance. Check your connection."
        />
      ) : null}
      {blockers?.usdc ? <Banner kind="warning" title={blockers.usdc} /> : null}
      {blockers?.sol ? <Banner kind="warning" title={blockers.sol} /> : null}
      {/* Pinned above the tab bar, as "Save plan" is. */}
      <PinnedFooter>
        <Button disabled={!canPay} label={`Pay ${i.priceText}`} loading={flowBusy} onPress={() => onPay(i)} size="large" />
      </PinnedFooter>
    </>
  )
}
