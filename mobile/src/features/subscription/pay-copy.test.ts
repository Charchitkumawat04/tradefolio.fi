import { describe, expect, it } from 'vitest'

import type { FlowStatus } from '@/features/capital/wallet-flow'

import { depositLine, keptRefusal, payBlockers, payStep, payView } from './pay-copy'

describe('T-PD-10 F2: a refused payment stays on "Plan and diary" until removed on purpose', () => {
  const rec = (over: Record<string, unknown> = {}) =>
    ({
      blockhash: 'b',
      createdAtMs: 1,
      kind: 'payment',
      refusedCode: 'REFERENCE_EXPIRED',
      signature: 'S1g',
      stage: 'refused',
      wallet: 'w',
      ...over,
    }) as Parameters<typeof keptRefusal>[0]
  it('shows the signature and the reason in plain words, never the code', () => {
    const v = keptRefusal(rec())!
    expect(v.signature).toBe('S1g')
    expect(v.title).toBe('Payment not accepted')
    expect(v.body).not.toContain('REFERENCE_EXPIRED')
    expect(v.body).toContain('Keep the transaction signature below.')
  })
  it('nothing for no record, an unreadable one, or one still being sent', () => {
    expect(keptRefusal(null)).toBeNull()
    expect(keptRefusal('unreadable')).toBeNull()
    expect(keptRefusal(rec({ stage: 'sent' }))).toBeNull()
  })
})

const ctx = { hasPlan: false, price: '12 USDC', to: '9aBc…4xYz', until: '14 Jan 2027' }
const st = (status: FlowStatus, extra: Partial<Parameters<typeof payView>[0]> = {}) => ({
  notSent: null,
  prepareFailed: false,
  refusedCode: null,
  status,
  ...extra,
})

describe('the pay screen after the tap, (e).4', () => {
  it('state 1: approve in the wallet', () => {
    expect(payView(st('awaiting-wallet'), ctx)).toMatchObject({
      body: 'Check that it shows 12 USDC to 9aBc…4xYz, then approve.',
      spinner: true,
      title: 'Approve in your wallet',
    })
  })
  it('state 2: cancelled', () => {
    expect(payView(st('declined'), ctx)).toMatchObject({
      body: 'Nothing was sent and nothing was charged.',
      primary: { label: 'Try again' },
      text: { label: 'Not now' },
      title: 'Payment cancelled',
    })
  })
  it('state 3: not sent, wallet or network', () => {
    expect(payView(st('no-answer'), ctx).body).toBe('Your wallet did not answer. Nothing was sent and nothing was charged.')
    expect(payView(st('idle', { prepareFailed: true }), ctx).body).toBe(
      'Could not reach Solana. Check your connection. Nothing was sent and nothing was charged.',
    )
  })
  it('state 4: sent, waiting; no button', () => {
    const v = payView(st('sending'), ctx)
    expect(v).toMatchObject({ primary: null, signature: true, spinner: true, title: 'Payment sent' })
  })
  it('state 5: sent, not confirmed; only "Check again", never a pay button', () => {
    const v = payView(st('unconfirmed'), ctx)
    expect(v.title).toBe('Sent, not confirmed yet')
    expect(v.body).toContain('Do not pay again.')
    expect(v.primary).toEqual({ action: 'check-again', label: 'Check again' })
    expect(v.form).toBe(false)
  })
  it('state 6: refused for good, with the reason in our words', () => {
    const v = payView(st('refused', { refusedCode: 'WRONG_TOKEN' }), ctx)
    expect(v.title).toBe('Payment not accepted')
    expect(v.body).toBe(
      'We could not accept this payment: it was not paid in USDC. Nothing is unlocked. Do not pay again. Keep the transaction signature below.',
    )
    expect(v.signature).toBe(true)
  })
  it('T-PD-10 F5: instructions renewed before signing are shown first, never signed unseen', () => {
    const v = payView(st('idle', { prepareFailed: true, prepareRenewed: true }), ctx)
    expect(v.form).toBe(false)
    expect(v.title).toBe('Check the payment again')
    expect(v.body).toBe('The payment request was renewed. Nothing was sent. Check it, then pay.')
    expect(v.primary).toEqual({ action: 'show-renewed', label: 'Show it' })
  })
  it('T-PD-10 F3: too close to its expiry after the wallet returned: not sent, in its own words', () => {
    const v = payView(st('not-sent', { notSent: 'expiring' }), ctx)
    expect(v.body).toContain('The payment request was about to expire, so the payment was not sent.')
    expect(v.primary?.action).toBe('try-again')
  })
  // T-PD-17 (c), changed from T-PD-10 F2: a refused payment may have moved 12 USDC, so its receipt is never removed from
  // the screen: Check again only. Nothing on it pays, removes or leaves silently.
  it('T-PD-17 (c): a refused payment keeps its receipt: Check again only', () => {
    const v = payView(st('refused', { refusedCode: 'REFERENCE_EXPIRED' }), ctx)
    const actions = [v.primary, v.secondary, v.text].filter(Boolean).map((a) => a!.action)
    expect(actions).toEqual(['check-again'])
    expect(v.body).toContain('Do not pay again.')
  })
  it('T-PD-05: every 422 and 409 refusal of verify has its own plain reason, never the server text or a code', () => {
    const codes = [
      'WRONG_PAYER',
      'AMBIGUOUS_PAYMENT',
      'TRANSFER_NOT_TOP_LEVEL',
      'WRONG_TOKEN',
      'WRONG_RECIPIENT',
      'AMOUNT_TOO_LOW',
      'REFERENCE_MISSING',
      'REFERENCE_EXPIRED',
      'REFERENCE_ALREADY_PAID',
      'TX_FAILED',
      'TX_TOO_OLD',
    ]
    const reasons = codes.map((code) => payView(st('refused', { refusedCode: code }), ctx).body)
    expect(new Set(reasons).size).toBe(codes.length)
    for (const r of reasons) {
      expect(r).not.toMatch(/[A-Z]{2,}_[A-Z]/)
      expect(r).toContain('Do not pay again.')
    }
  })
  it('state 7: could not tell', () => {
    expect(payView(st('unknown'), ctx)).toMatchObject({
      secondary: { action: 'checked-nothing-sent', label: 'I have checked: nothing was sent' },
      title: 'Check your wallet first',
    })
  })
  it('state 8: paid', () => {
    expect(payView(st('done'), ctx)).toMatchObject({
      body: 'You have My plan, the check and the diary until 14 Jan 2027. Nothing renews by itself.',
      primary: { label: 'Write my plan' },
      title: 'Paid',
    })
    expect(payView(st('done'), { ...ctx, hasPlan: true }).primary?.label).toBe('Open my diary')
  })
  it('never offers to pay again once a payment may have been sent', () => {
    for (const s of ['sending', 'confirming', 'unconfirmed', 'refused', 'unknown'] as const) {
      const v = payView(st(s), ctx)
      expect(v.form).toBe(false)
      expect(v.primary?.action).not.toBe('try-again')
    }
  })
  it('no title says success, failed or error', () => {
    const all = ['idle', 'awaiting-wallet', 'declined', 'no-answer', 'not-sent', 'sending', 'unconfirmed', 'refused', 'expired', 'failed-on-chain', 'unknown', 'done'] as const
    for (const s of all) expect(payView(st(s), ctx).title).not.toMatch(/success|failed|error/i)
  })
})

describe('the disabled button, (e).3', () => {
  const b = { amount: 12_000_000n, lamports: 10_000n, needLamports: 5_000n, price: '12 USDC', usdc: 25_400_000n, usdcText: '25.40 USDC' }
  it('is enabled with enough USDC and SOL', () => {
    expect(payBlockers(b)).toEqual({ sol: null, unreadable: false, usdc: null })
  })
  it('says how much USDC there is and how much is needed', () => {
    expect(payBlockers({ ...b, usdc: 4_200_000n, usdcText: '4.20 USDC' }).usdc).toBe('You have 4.20 USDC. This needs 12 USDC.')
  })
  it('names too little SOL for the fee, and both when both', () => {
    const v = payBlockers({ ...b, lamports: 4_999n, usdc: 0n, usdcText: '0.00 USDC' })
    expect(v.sol).toBe("Your wallet has too little SOL for Solana's network fee.")
    expect(v.usdc).toBe('You have 0.00 USDC. This needs 12 USDC.')
  })
  it('a balance that cannot be read blocks with its own reason', () => {
    expect(payBlockers({ ...b, usdc: null }).unreadable).toBe(true)
  })
})

describe("T-PD-10 F4: the one-time deposit for the recipient's USDC account is its own line, not a network fee", () => {
  it('names the deposit and its amount in SOL when the account does not exist yet', () => {
    expect(depositLine(2_039_280n)).toEqual({
      k: 'One-time account deposit',
      v: "0.00203928 SOL, to open tradefolio.fi's USDC account",
    })
  })
  it('no line when the account exists', () => {
    expect(depositLine(0n)).toBeNull()
  })
  it('too little SOL names the deposit too when there is one', () => {
    const b = { amount: 12_000_000n, lamports: 10_000n, needLamports: 2_044_280n, price: '12 USDC', usdc: 12_000_000n, usdcText: '12.00 USDC' }
    expect(payBlockers({ ...b, depositLamports: 2_039_280n }).sol).toBe(
      "Your wallet has too little SOL for Solana's network fee and the one-time account deposit.",
    )
  })
})

describe('a refusal is always plain words, never the backend code (T-PD-07 part 3)', () => {
  it.each(['TX_VERSION_UNSUPPORTED', 'SOMETHING_NEW_FROM_THE_BACKEND', null])('%s', (code) => {
    const v = payView(st('refused', { refusedCode: code }), ctx)
    const text = JSON.stringify(v)
    expect(text).not.toMatch(/[A-Z]{2,}_[A-Z_]+/)
    expect(text).not.toMatch(/no reason given/)
  })

  it('names the transaction version refusal', () => {
    expect(JSON.stringify(payView(st('refused', { refusedCode: 'TX_VERSION_UNSUPPORTED' }), ctx))).toMatch(
      /kind of transaction our server cannot check yet/,
    )
  })
})

describe('T-PD-12: a wallet that changed the payment is named in plain words', () => {
  it('says which program the wallet added', () => {
    const v = payView(st('not-sent', { notSent: 'discarded', walletChange: 'it added an instruction for the Token Program' }), ctx)
    expect(JSON.stringify(v)).toContain(
      'Your wallet changed this payment before signing: it added an instruction for the Token Program. It was not sent. Nothing was sent and nothing was charged.',
    )
  })
})

describe('T-PD-14 P1.1: held after conflicting answers', () => {
  it('Status not confirmed, Check again only, never nothing-charged and never a pay button', () => {
    const v = payView(st('held'), ctx)
    expect(v.title).toBe('Status not confirmed')
    expect(v.primary).toEqual({ action: 'check-again', label: 'Check again' })
    expect(JSON.stringify(v)).not.toMatch(/nothing was charged|Try again/i)
    expect(JSON.stringify(v)).not.toMatch(/"action":"(pay|try-again|review)"/)
  })
})

describe('T-PD-14 P1.2: every retry goes back through review', () => {
  it('Try again and Show it return to the review form; nothing signs straight from a retry', () => {
    expect(payStep('try-again')).toBe('review')
    expect(payStep('show-renewed')).toBe('review')
    expect(payStep('check-again')).toBe('check-again')
    expect(payStep('dismiss-refused')).toBe('dismiss-refused')
  })
})

describe('T-PD-14 P2.3: unknown status never renders blank details', () => {
  it('neutral words when price or recipient is not known', () => {
    const v = payView(st('unknown'), { ...ctx, price: '', to: '' })
    expect(JSON.stringify(v)).not.toMatch(/shows\s+to|to\s*,/)
    expect(v.body).toMatch(/If it shows a payment to tradefolio\.fi, do not pay again\./)
    expect(payView(st('unknown'), ctx).body).toMatch(/If it shows 12 USDC to 9aBc…4xYz, do not pay again\./)
  })
})

describe('T-PD-15: a failed pre-sign simulation, in words', () => {
  it('the payment: Solana\'s check failed before the wallet opened', () => {
    expect(JSON.stringify(payView(st('not-sent', { notSent: 'simulation' }), ctx))).toContain(
      'Solana\'s check of this payment failed before your wallet was opened, so it was not sent. Nothing was sent and nothing was charged.',
    )
  })
})

describe('T-PD-17 (b): an unreadable record is cleared only by the explicit check', () => {
  it('"I have checked: nothing was sent" clears the unreadable record (and only that)', () => {
    expect(payStep('checked-nothing-sent')).toBe('clear-unreadable')
  })
})
