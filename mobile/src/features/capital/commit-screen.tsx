// The one commitment screen (PLAN_DIARY.md (f).2 and (f).3), and its kill switch variant ((j).3). The wallet's own
// approval is the confirmation; this screen says beforehand what it means. Nothing ends or changes until Solana has made
// the note final and the backend has recorded it.

import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { plainApiError } from '@/features/data/error-text'
import { depositLine, payBlockers } from '@/features/subscription/pay-copy'
import { usdcText } from '@/features/subscription/use-subscription'
import { color, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Banner, Button, PinnedFooter, SectionHead } from '@/ui/primitives'
import { T } from '@/ui/text'

import { checkAmount, formatUsd, rangeHelper } from './amount'
import { heldRestart, type CapitalState } from './capital-api'
import {
  commitLabel as commitLabel_,
  commitView,
  feeTerms,
  heldRestartView,
  moneySentText,
  restartCopy,
  restartFeeRefusedText,
  savedTerms,
} from './commit-copy'
import { signingInProgress, signingInProgressText } from './restart-attempt'
import { RESTART_FEE_BASE_UNITS, RestartFeeRefused } from './restart-fee'
import { AmountField, KeyValue, shortAddress, TransactionRow, WordForWord } from './ui'
import { FEE_LAMPORTS, useCapitalFlow, useCommitNote, useLamports, useOnMainnet, useRestartBalances } from './use-capital'
import { ShowAgain } from './wallet-flow'

export function CommitForm({ capital, endsJourney }: { capital: CapitalState; endsJourney: number | null }) {
  const flow = useCapitalFlow()
  const onMainnet = useOnMainnet()
  const lamports = useLamports(capital.address)
  const [text, setText] = useState('')
  const journey = endsJourney === null ? 1 : endsJourney + 1

  // A note already on its way decides the amount and the journey shown, whatever is typed.
  const pending = flow.pending?.capital
  const amount = checkAmount(text, capital.policy)
  const target = amount.ok ? { amountMicroUsd: amount.microUsd, endsJourney, journey } : null
  const shownEnds = pending ? pending.endsJourney : endsJourney
  // The note is asked for only while a commit can start; it stays on screen while the wallet is open.
  const base = commitView(flow, { endsJourney: shownEnds })
  const note = useCommitNote(target, base.button && !base.busy)

  const shownAmount = pending ? formatUsd(pending.amountMicroUsd) : amount.ok ? formatUsd(amount.microUsd) : null
  const tooLittleSol = lamports.data !== undefined && lamports.data < FEE_LAMPORTS
  // The note must be for exactly the amount on screen (the typed amount may be newer than the note).
  const noteReady =
    note.data !== undefined &&
    target !== null &&
    !note.isFetching &&
    note.data.amountMicroUsd === target.amountMicroUsd &&
    note.data.journey === target.journey &&
    note.data.endsJourney === target.endsJourney
  // T-PD-13: a restart whose note carries the 5 USDC fee (journey 2+): its own lines, balance check and button.
  const fee = endsJourney !== null && noteReady ? (note.data?.restartFee ?? null) : null
  // T-PD-17 (a): the terms shown come from the record or the reviewed note first (approval, cold resume), then the
  // ready note; missing data is "not known", never free.
  const terms = feeTerms({
    endsJourney: shownEnds,
    noteFee: endsJourney !== null ? note.data?.restartFee : null,
    noteReady,
    // T-PD-18: the receipt, or the terms of the approval in flight; otherwise the one current quote below.
    saved: savedTerms({ pending, reviewed: flow.reviewed?.capital, status: flow.status }),
  })
  const view = commitView(flow, {
    // T-PD-22: the journey in force that the refusal named, never an assumed "earlier journey continues".
    currentJourney: flow.pending?.refusedJourney ?? null,
    endsJourney: shownEnds,
    fee: terms.kind,
  })
  // T-PD-22: the challenge answered 409 RESTART_FEE_UNMATCHED: a fee from this wallet is held. No quote, no pay button.
  // T-PD-30 (finding 1): or the fresh note asked for right before the wallet opened answered the hold.
  const held =
    endsJourney === null ? null : ((note.isError ? heldRestart(note.error) : null) ?? heldRestart(flow.prepareError))
  // T-PD-37: the pre-sign reservation is held by another signing attempt for this wallet.
  const signing = signingInProgress(flow.prepareError)
  const heldView = held ? heldRestartView({ ...held, ended: endsJourney }) : null
  const restart = terms.kind === 'paid' ? restartCopy({ journey: pending?.journey ?? journey, to: shortAddress(terms.recipient) }) : null
  const balances = useRestartBalances(capital.address, fee)
  const blockers =
    fee && balances.data
      ? payBlockers({
          ...balances.data,
          amount: RESTART_FEE_BASE_UNITS,
          price: '5 USDC',
          usdcText: balances.data.usdc === null ? null : usdcText(balances.data.usdc),
        })
      : null
  const feeBlocked = fee !== null && (blockers === null || blockers.unreadable || blockers.usdc !== null || blockers.sol !== null)
  const deposit = fee && balances.data ? depositLine(balances.data.depositLamports) : null
  const canCommit =
    !held &&
    view.button && !view.busy && noteReady && terms.kind !== 'unknown' && onMainnet && !(fee ? feeBlocked : tooLittleSol)

  // T-PD-18: from the same terms as the lines above; "Checking restart fee…" while they change, never "$0.00".
  const commitLabel = commitLabel_(terms, { amount: shownAmount, endsJourney: shownEnds, journey: pending?.journey ?? journey })

  if (view.done && flow.result) return null // the portfolio opens with its panel (capital-gate.tsx)

  return (
    <View style={{ gap: space[5] }}>
      <View style={{ gap: space[2] }}>
        <T accessibilityRole="header" variant="lead">
          {endsJourney === null ? 'Choose your paper capital, once' : `Choose your paper capital for journey ${journey}`}
        </T>
        <T tone={color.muted} variant="body">
          {endsJourney === null
            ? 'The virtual money your paper trades start from, fixed for this journey. You approve a real Solana transaction that records your wallet address, journey number and virtual capital publicly. It sends no money to anyone and costs a network fee in SOL.'
            : restart
              ? `The virtual money journey ${journey} starts from, fixed for that journey. The transaction pays the 5 USDC restart fee and records your wallet address, journey number and virtual capital publicly. It costs a network fee in SOL. Journey ${endsJourney} ends once it is verified.`
              : terms.kind === 'free'
                ? `The virtual money journey ${journey} starts from, fixed for that journey. The transaction records your wallet address, journey number and virtual capital publicly. It sends no money to anyone and costs a network fee in SOL. Journey ${endsJourney} ends once it is verified.`
                : `The virtual money journey ${journey} starts from, fixed for that journey. The transaction records your wallet address, journey number and virtual capital publicly, and costs a network fee in SOL. Any restart fee is shown below once it is checked. Journey ${endsJourney} ends once it is verified.`}
        </T>
      </View>

      {/* T-PD-25: the amount, what is approved and the note are a card each; the wording is unchanged. */}
      <Card>
        <AmountField
          error={text !== '' && !amount.ok ? amount.error : null}
          helper={rangeHelper(capital.policy)}
          label="Paper capital"
          locked={view.locked || pending !== undefined || held !== null}
          onChange={setText}
          value={pending ? formatUsd(pending.amountMicroUsd).slice(1) : text}
        />
      </Card>

      <Card gap={space[1]}>
        <SectionHead title="What you will approve" />
        <KeyValue k="Money sent" v={moneySentText(terms, { amountEntered: amount.ok, endsJourney: shownEnds, journey })} />
        {restart ? <KeyValue k={restart.feeLine.k} v={restart.feeLine.v} /> : null}
        <KeyValue k="Network fee" v="Solana's own small fee, paid in SOL from your wallet. None of it goes to tradefolio.fi" />
        {deposit ? <KeyValue k={deposit.k} v={deposit.v} /> : null}
        {restart ? <T variant="meta">{restart.under}</T> : null}
        <KeyValue k="What it is" v="A public note on Solana" />
        <KeyValue k="Can change" v="Never" />
      </Card>

      <Card>
        <T variant="meta">The note, word for word</T>
        <WordForWord
          text={noteReady && note.data ? note.data.memo : 'Enter an amount to see the note.'}
        />
        <T variant="meta">Anyone can read it on Solana. It shows this wallet&apos;s address and the amount.</T>
      </Card>

      {held ? (
        // T-PD-22: the same receipt state as a held commit: Check again only, never a connection error or a pay button.
        <Card gap={space[3]}>
          <T variant="bodyStrong">{heldView?.title}</T>
          <T variant="body">{heldView?.body}</T>
          {held.signature ? <TransactionRow signature={held.signature} /> : null}
          <Button label="Check again" onPress={() => void note.refetch().then(() => flow.forget())} />
        </Card>
      ) : note.isError && target && note.error instanceof RestartFeeRefused && endsJourney !== null ? (
        // T-PD-13: the server asked for another fee; nothing is built and the wallet is not opened.
        <Banner body={restartFeeRefusedText(endsJourney)} kind="error" title="Restart fee not accepted" />
      ) : note.isError && target ? (
        <Banner
          action={<Button label="Try again" onPress={() => void note.refetch()} variant="text" />}
          body="Check your connection. Nothing was written."
          kind="error"
          title="Could not prepare the note"
        />
      ) : null}
      {flow.prepareError instanceof ShowAgain ? (
        // T-PD-10 F5/F8: the note was too close to its expiry; the new one is shown before anything is signed.
        <Banner
          action={
            <Button
              label="Show the new note"
              onPress={() => void note.refetch().then(() => flow.forget())}
              variant="text"
            />
          }
          body="The note was renewed. Nothing was written. Read the new note, then commit."
          kind="warning"
          title="Read the note again"
        />
      ) : signing ? (
        // T-PD-37: another attempt holds this wallet's signing reservation; the wallet was not opened.
        <Banner kind="warning" title={signingInProgressText(signing.minutes)} />
      ) : flow.prepareError && !held ? (
        <Banner body={`${plainApiError(flow.prepareError)} ${endsJourney === null ? 'Nothing was written and your paper capital is not set.' : `Nothing was written. Journey ${endsJourney} continues.`}`} kind="warning" title="Not committed" />
      ) : null}
      {view.banner ? <Banner body={view.banner.body} kind={view.banner.kind} title={view.banner.title} /> : null}
      {!onMainnet ? (
        <Banner body="Your paper capital is written on Solana mainnet. Switch the app to mainnet first." kind="warning" title="Not on mainnet" />
      ) : null}
      {fee && view.button && blockers?.unreadable ? (
        <Banner body="Check your connection, then try again. Nothing was paid." kind="warning" title="Could not read your wallet's balances" />
      ) : null}
      {fee && view.button && blockers?.usdc ? <Banner body={blockers.usdc} kind="warning" title="Not enough USDC" /> : null}
      {fee && view.button && blockers?.sol ? <Banner kind="warning" title={blockers.sol} /> : null}
      {!fee && !held && tooLittleSol && view.button ? (
        <Banner kind="warning" title="Your wallet has too little SOL for Solana's network fee." />
      ) : null}

      {view.button && !held ? (
        // Pinned above the tab bar, as "Save plan" is (phone finding: it sat under the bar until scrolled).
        <PinnedFooter>
          <Button
            disabled={!canCommit}
            label={commitLabel}
            loading={view.busy}
            onPress={() => {
              if (noteReady && note.data && target) flow.commit(note.data, target)
            }}
            size="large"
          />
          {/* On glass, text is ink (ui/glass.tsx). */}
          <T style={{ textAlign: 'center' }} tone={color.ink} variant="meta">
            {view.underButton ?? 'This cannot be undone.'}
          </T>
        </PinnedFooter>
      ) : null}

      {view.waiting ? (
        <Card gap={space[3]}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
            <ActivityIndicator color={color.brand} />
            <T style={{ flex: 1 }} variant="body">
              {view.waiting}
            </T>
          </View>
          {flow.signature ? <TransactionRow signature={flow.signature} /> : null}
        </Card>
      ) : null}

      {view.notRecorded ? (
        <Card gap={space[3]}>
          <T variant="bodyStrong">{view.notRecorded.title}</T>
          <T variant="body">{view.notRecorded.body}</T>
          {flow.signature ? <TransactionRow signature={flow.signature} /> : null}
          <Button label="Check again" onPress={flow.checkAgain} />
        </Card>
      ) : null}

      {view.refused ? (
        <Card gap={space[3]}>
          <T variant="bodyStrong">{view.refused.title}</T>
          <T variant="body">{view.refused.body}</T>
          {flow.signature ? <TransactionRow signature={flow.signature} /> : null}
          {/* T-PD-17 (c): a possibly paid refusal and an unreadable record offer Check again only. */}
          {view.refusedAction === 'start-again' ? (
            <Button label="Start again" onPress={flow.dismissRefused} variant="secondary" />
          ) : (
            <Button label="Check again" onPress={flow.checkAgain} />
          )}
        </Card>
      ) : null}
    </View>
  )
}
