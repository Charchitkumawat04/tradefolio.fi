import { describe, expect, it } from 'vitest'

import {
  commitLabel,
  commitView,
  feeTerms,
  killSwitchConsent,
  moneySentText,
  restartCopy,
  restartFeeRefusedText,
  savedTerms,
} from './commit-copy'

const first = { endsJourney: null }
const kill = { endsJourney: 2 }
const st = (status: Parameters<typeof commitView>[0]['status'], notSent: 'discarded' | 'expiring' | null = null) => ({
  notSent,
  refusedCode: null,
  status,
})

describe('the commitment screen states, (f).3 and (j).3', () => {
  it('state 3: waiting for the wallet', () => {
    const v = commitView(st('awaiting-wallet'), first)
    expect(v.busy).toBe(true)
    expect(v.underButton).toBe('Approve the note in your wallet. It sends no money.')
  })
  it('states 4 and 5: cancelled, no answer; with the kill switch, the journey continues', () => {
    expect(commitView(st('declined'), first).banner).toEqual({
      body: 'You cancelled in your wallet. Nothing was written and your paper capital is not set.',
      kind: 'warning',
      title: 'Not committed',
    })
    expect(commitView(st('no-answer'), first).banner?.body).toBe(
      'Your wallet did not answer. Nothing was written and your paper capital is not set.',
    )
    expect(commitView(st('declined'), kill).banner?.body).toBe(
      'You cancelled in your wallet. Nothing was written. Journey 2 continues.',
    )
  })
  it('state 7: written, waiting; the field is locked and there is no button', () => {
    const v = commitView(st('sending'), first)
    expect(v).toMatchObject({ button: false, locked: true, waiting: 'Written. Waiting for Solana to confirm it.' })
  })
  it('state 8: written, not recorded yet, never a second commit', () => {
    expect(commitView(st('unconfirmed'), first)).toMatchObject({
      button: false,
      notRecorded: {
        body: 'The note is on Solana, but we could not record it yet. Do not commit again.',
        title: 'Written, not recorded yet',
      },
    })
    expect(commitView(st('unconfirmed'), kill).notRecorded?.body).toBe(
      'The note is on Solana, but we could not record it yet. Do not commit again. Journey 2 stays open until it is recorded.',
    )
  })
  it('state 9: expired, with the fee sentence because it never landed', () => {
    expect(commitView(st('expired'), first).banner?.body).toBe(
      'Solana did not confirm the note in time, so your paper capital is not set. You paid no fee for it.',
    )
  })
  it('the button returns after every "not committed" state', () => {
    for (const s of ['declined', 'no-answer', 'expired', 'failed-on-chain'] as const)
      expect(commitView(st(s), first)).toMatchObject({ button: true, locked: false })
    expect(commitView(st('not-sent', 'discarded'), first)).toMatchObject({ button: true, locked: false })
  })
  it('T-PD-10 F3: a note too close to its expiry after the wallet returned is not sent, in its own words', () => {
    const v = commitView(st('not-sent', 'expiring'), first)
    expect(JSON.stringify(v)).toContain('The note was about to expire, so it was not sent.')
    expect(v).toMatchObject({ button: true, locked: false })
  })
  it('no state uses "success", "failed" or "error" in its words', () => {
    const all = ['idle', 'preparing', 'awaiting-wallet', 'declined', 'no-answer', 'not-sent', 'sending', 'confirming', 'unconfirmed', 'refused', 'expired', 'failed-on-chain', 'unknown', 'done'] as const
    for (const s of all) {
      const text = JSON.stringify(commitView(st(s), first))
      expect(text).not.toMatch(/success|failed|error/i)
    }
  })
  it('a refusal never shows the backend code (T-PD-07 part 3)', () => {
    // T-PD-17 (c): a verified free restart keeps the general sentence; a possibly paid one has its own (no code either).
    const text = JSON.stringify(commitView({ ...st('refused'), refusedCode: 'TX_VERSION_UNSUPPORTED' }, { ...kill, fee: 'free' }))
    expect(text).not.toMatch(/TX_VERSION_UNSUPPORTED|refused\)/)
    expect(text).toMatch(/tradefolio\.fi could not accept this note[.:][^"]*Journey 2 continues\./)
    expect(JSON.stringify(commitView({ ...st('refused'), refusedCode: 'TX_VERSION_UNSUPPORTED' }, kill))).not.toMatch(/TX_VERSION_UNSUPPORTED/)
  })
  it('T-PD-10 F7: TX_VERSION_UNSUPPORTED has its own plain final sentence; other codes keep the general one', () => {
    const v = commitView({ ...st('refused'), refusedCode: 'TX_VERSION_UNSUPPORTED' }, first)
    expect(v.refused?.body).toBe(
      'tradefolio.fi could not accept this note: your wallet built a kind of transaction our server cannot check yet. Your paper capital is not set. You can start again with a new note.',
    )
    const other = commitView({ ...st('refused'), refusedCode: 'MEMO_MISMATCH' }, first)
    expect(other.refused?.body).toBe(
      'tradefolio.fi could not accept this note. Your paper capital is not set. You can start again with a new note.',
    )
    for (const code of ['TX_VERSION_UNSUPPORTED', 'MEMO_MISMATCH', 'CAPITAL_NONCE_EXPIRED', 'SOMETHING_NEW'])
      expect(JSON.stringify(commitView({ ...st('refused'), refusedCode: code }, kill))).not.toContain(code)
  })
})

describe('T-PD-12: a wallet that changed the note is named in plain words', () => {
  it('says which program the wallet added, so it can be diagnosed on the phone', () => {
    const v = commitView({ ...st('not-sent', 'discarded'), walletChange: 'it added an instruction for the System Program' }, first)
    expect(v.banner?.body).toBe(
      'Your wallet changed this note before signing: it added an instruction for the System Program. It was not sent. Nothing was written and your paper capital is not set.',
    )
  })
  it('without a known change, the earlier sentence stays', () => {
    expect(commitView(st('not-sent', 'discarded'), first).banner?.body).toMatch(/^Your wallet returned something other than this note/)
  })
})

describe('T-PD-13: the restart fee, in words', () => {
  it('journey 2+: its own fee line, the one-per-restart line, and the button names the payment', () => {
    const c = restartCopy({ journey: 3, to: 'AbCd…WxYz' })
    expect(c.feeLine).toEqual({ k: 'Restart fee', v: '5 USDC, to tradefolio.fi · AbCd…WxYz' })
    expect(c.moneySent).toBe('5 USDC, the restart fee, to tradefolio.fi.')
    expect(c.under).toBe('One payment per restart. Your first journey was free.')
    expect(c.button).toBe('Pay 5 USDC and start journey 3')
  })
  it('the kill switch consent names the fee', () => {
    expect(killSwitchConsent(2)).toBe('I end journey 2. It stays in my history. I pay 5 USDC to start journey 3.')
  })
  it('a fee the app does not accept: the wallet is not opened, plainly', () => {
    expect(restartFeeRefusedText(2)).toBe(
      'tradefolio.fi asked for a restart fee other than 5 USDC, so your wallet was not opened. Nothing was paid. Journey 2 continues.',
    )
  })
  it('no refund or profit language anywhere', () => {
    const all = JSON.stringify([restartCopy({ journey: 2, to: 'x' }), killSwitchConsent(1), restartFeeRefusedText(1)])
    expect(all).not.toMatch(/refund|profit|earn|return on/i)
  })
})

describe('T-PD-14 P1.1: a held note', () => {
  it('Status not confirmed, no commit button', () => {
    const v = commitView(st('held'), kill)
    expect(v).toMatchObject({ button: false, notRecorded: { title: 'Status not confirmed' } })
  })
})

describe('T-PD-15: a failed pre-sign simulation, in words', () => {
  it('the commitment: Solana\'s check failed before the wallet opened', () => {
    expect(commitView(st('not-sent', 'simulation' as never), kill).banner?.body).toBe(
      'Solana\'s check of this note failed before your wallet was opened, so it was not sent. Nothing was written. Journey 2 continues.',
    )
  })
})

describe('T-PD-17 (a): a paid restart never says it sends no money', () => {
  const PAID = { kind: 'paid' as const, recipient: 'Fee1111111111111111111111111111111111111111' }
  it('wallet open, paid: the prompt names 5 USDC to tradefolio.fi and SOL charges', () => {
    expect(commitView(st('awaiting-wallet'), { endsJourney: 1, fee: 'paid' }).underButton).toBe(
      'Review 5 USDC to tradefolio.fi in your wallet. SOL charges also apply.',
    )
  })
  it('wallet open, fee not known: never "no money"', () => {
    const u = commitView(st('awaiting-wallet'), { endsJourney: 1 }).underButton ?? ''
    expect(u).not.toMatch(/no money|None/i)
    expect(u).toBe('Approve in your wallet only what it shows. Check the amount there.')
  })
  it('wallet open, verified free quote: "It sends no money" is allowed', () => {
    expect(commitView(st('awaiting-wallet'), { endsJourney: 1, fee: 'free' }).underButton).toBe(
      'Approve the note in your wallet. It sends no money.',
    )
  })
  it('the fee terms: saved terms win; a ready note decides next; otherwise unknown', () => {
    const saved = (restartFee: unknown) =>
      ({ amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'n0000000', ...(restartFee === 'absent' ? {} : { restartFee }) }) as never
    expect(feeTerms({ endsJourney: 1, noteFee: undefined, noteReady: false, saved: saved({ recipient: PAID.recipient, units: '5000000' }) })).toEqual(PAID)
    expect(feeTerms({ endsJourney: 1, noteFee: undefined, noteReady: false, saved: saved(null) })).toEqual({ kind: 'free' })
    // An older record without the fee, on a restart: not known (cold resume).
    expect(feeTerms({ endsJourney: 1, noteFee: undefined, noteReady: false, saved: saved('absent') })).toEqual({ kind: 'unknown' })
    expect(feeTerms({ endsJourney: 1, noteFee: { recipient: PAID.recipient } as never, noteReady: true, saved: null })).toEqual(PAID)
    expect(feeTerms({ endsJourney: 1, noteFee: null, noteReady: true, saved: null })).toEqual({ kind: 'free' })
    // Loading, or the amount edited since the quote: not known.
    expect(feeTerms({ endsJourney: 1, noteFee: { recipient: PAID.recipient } as never, noteReady: false, saved: null })).toEqual({ kind: 'unknown' })
  })
  it('"Money sent": paid names the fee; unknown says it is being checked; only free says none', () => {
    expect(moneySentText(PAID, { amountEntered: true, endsJourney: 1, journey: 2 })).toBe(
      '5 USDC, the restart fee, to tradefolio.fi.',
    )
    expect(moneySentText({ kind: 'unknown' }, { amountEntered: true, endsJourney: 1, journey: 2 })).toBe('Checking restart fee…')
    expect(moneySentText({ kind: 'unknown' }, { amountEntered: false, endsJourney: 1, journey: 2 })).toBe(
      'Enter paper capital to check the restart fee.',
    )
    expect(moneySentText({ kind: 'unknown' }, { amountEntered: true, endsJourney: null, journey: 1 })).toBe('Checking the note…')
    expect(moneySentText({ kind: 'free' }, { amountEntered: true, endsJourney: 1, journey: 2 })).toBe('None, to anyone')
  })
})

describe('T-PD-17 (c): a possibly paid restart that was refused', () => {
  const refused = { notSent: null, refusedCode: 'CAPITAL_ALREADY_COMMITTED', status: 'refused' as const }
  it('paid: "Restart not recorded. Do not pay again.", Check again only', () => {
    // T-PD-22: CAPITAL_ALREADY_COMMITTED may follow another receipt's win, so the journey comes from current_journey.
    const v = commitView(refused, { currentJourney: 1, endsJourney: 1, fee: 'paid' })
    expect(v.refused?.title).toBe('Restart not recorded. Do not pay again.')
    expect(v.refused?.body).toBe(
      'tradefolio.fi has not recorded this restart. Keep the transaction below: it is your receipt. Check again later, or contact support with it. Journey 1 continues.',
    )
    expect(v.refused?.body).not.toMatch(/start again|new note/i)
    expect(v.refusedAction).toBe('check-again')
  })
  it('fee not known (an older record): treated as possibly paid', () => {
    expect(commitView(refused, { endsJourney: 1 }).refusedAction).toBe('check-again')
  })
  it('a verified free note keeps "start again with a new note"', () => {
    const v = commitView(refused, { endsJourney: null, fee: 'free' })
    expect(v.refused?.body).toContain('You can start again with a new note.')
    expect(v.refusedAction).toBe('start-again')
  })
  it('an unreadable record offers Check again, never Start again', () => {
    expect(commitView({ notSent: null, refusedCode: null, status: 'unknown' }, { endsJourney: 1 }).refusedAction).toBe('check-again')
  })
})

describe('T-PD-18: one current quote on the editable form; reviewed terms only for the approval in flight', () => {
  const PAYEE_A = 'Fee1111111111111111111111111111111111111111'
  const PAYEE_B = 'Fee2222222222222222222222222222222222222222'
  const cap = (restartFee: unknown) =>
    ({ amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'n0000000', restartFee }) as never
  const terms = (a: { status: string; pending?: unknown; reviewed?: unknown; noteReady: boolean; noteFee: unknown }) =>
    feeTerms({
      endsJourney: 1,
      noteFee: a.noteFee as never,
      noteReady: a.noteReady,
      saved: savedTerms({ pending: a.pending as never, reviewed: a.reviewed as never, status: a.status as never }),
    })

  it('free reviewed, then declined, then a paid quote: the form shows the paid quote', () => {
    expect(terms({ noteFee: { recipient: PAYEE_A }, noteReady: true, reviewed: cap(null), status: 'declined' })).toEqual({
      kind: 'paid',
      recipient: PAYEE_A,
    })
  })
  it('paid reviewed, then timed out, then a free quote: the form shows free', () => {
    expect(terms({ noteFee: null, noteReady: true, reviewed: cap({ recipient: PAYEE_A, units: '5000000' }), status: 'no-answer' })).toEqual({
      kind: 'free',
    })
  })
  it('a changed recipient after a cancel: the new quote’s recipient', () => {
    expect(
      terms({ noteFee: { recipient: PAYEE_B }, noteReady: true, reviewed: cap({ recipient: PAYEE_A, units: '5000000' }), status: 'not-sent' }),
    ).toEqual({ kind: 'paid', recipient: PAYEE_B })
  })
  it('while the wallet is open, the reviewed terms are the ones shown', () => {
    expect(
      terms({ noteFee: null, noteReady: false, reviewed: cap({ recipient: PAYEE_A, units: '5000000' }), status: 'awaiting-wallet' }),
    ).toEqual({ kind: 'paid', recipient: PAYEE_A })
  })
  it('cold resume: the saved record decides, whatever the form holds', () => {
    expect(
      terms({ noteFee: null, noteReady: true, pending: cap({ recipient: PAYEE_A, units: '5000000' }), status: 'unconfirmed' }),
    ).toEqual({ kind: 'paid', recipient: PAYEE_A })
  })
  it('the button: never "Commit $0.00"; checking while the terms change', () => {
    expect(commitLabel({ kind: 'unknown' }, { amount: null, endsJourney: 1, journey: 2 })).toBe('Enter paper capital')
    expect(commitLabel({ kind: 'unknown' }, { amount: '$5,000.00', endsJourney: 1, journey: 2 })).toBe('Checking restart fee…')
    expect(commitLabel({ kind: 'unknown' }, { amount: '$5,000.00', endsJourney: null, journey: 1 })).toBe('Checking the note…')
    expect(commitLabel({ kind: 'paid', recipient: PAYEE_A }, { amount: '$5,000.00', endsJourney: 1, journey: 2 })).toBe(
      'Pay 5 USDC and start journey 2',
    )
    expect(commitLabel({ kind: 'free' }, { amount: '$5,000.00', endsJourney: 1, journey: 2 })).toBe('End journey 1 and commit $5,000.00')
    expect(commitLabel({ kind: 'free' }, { amount: '$5,000.00', endsJourney: null, journey: 1 })).toBe('Commit $5,000.00')
  })
  it('the paid money line no longer says "Nothing else" beside the SOL and deposit charges', () => {
    expect(moneySentText({ kind: 'paid', recipient: PAYEE_A }, { amountEntered: true, endsJourney: 1, journey: 2 })).not.toMatch(
      /Nothing else/,
    )
  })
})
