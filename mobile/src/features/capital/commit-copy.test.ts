import { describe, expect, it } from 'vitest'

import { commitView, killSwitchConsent, restartCopy, restartFeeRefusedText } from './commit-copy'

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
    const text = JSON.stringify(commitView({ ...st('refused'), refusedCode: 'TX_VERSION_UNSUPPORTED' }, kill))
    expect(text).not.toMatch(/TX_VERSION_UNSUPPORTED|refused\)/)
    expect(text).toMatch(/tradefolio\.fi could not accept this note[.:][^"]*Journey 2 continues\./)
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
    expect(c.moneySent).toBe('5 USDC, the restart fee, to tradefolio.fi. Nothing else.')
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
