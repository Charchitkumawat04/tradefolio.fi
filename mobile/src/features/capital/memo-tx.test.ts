import {
  type Address,
  getCompiledTransactionMessageDecoder,
  getCompiledTransactionMessageEncoder,
  getUtf8Decoder,
} from '@solana/kit'
import { describe, expect, it } from 'vitest'

import { checkAmount, formatUsd, parseUsdInput, rangeHelper } from './amount'
import {
  assertCommitmentShape,
  buildCommitmentTransaction,
  checkCommitmentMessage,
  CommitmentRefused,
  killSwitchLine,
  MAX_COMMITMENT_BYTES,
  MEMO_PROGRAM,
  parseUsdText,
} from './memo-tx'
import { COMMIT_UNIT_LIMIT, COMPUTE_BUDGET_PROGRAM, unitLimitData, unitPriceData, UNIT_PRICE_MICROLAMPORTS } from './compute-budget'
import { labelAddress, labelBlockhash } from './test-keys'
import { decodeMessage, TxShapeError } from './tx-shape'

const WALLET = labelAddress('user wallet')
const OTHER = labelAddress('someone else')
const LIFETIME = { blockhash: labelBlockhash('recent'), lastValidBlockHeight: 300_000_000n }

function message(over: { wallet?: string; journey?: number; capital?: string; kill?: string | null; chain?: string } = {}) {
  const lines = [
    'tradefolio.fi paper capital commitment',
    `Wallet: ${over.wallet ?? WALLET}`,
    `Journey: ${over.journey ?? 1}`,
    `Capital: ${over.capital ?? '2,500.00'} USD (virtual)`,
    'This commits virtual capital. It moves no funds. It cannot be changed.',
    ...(over.kill ? [over.kill] : []),
    `Chain ID: ${over.chain ?? 'mainnet'}`,
    'Nonce: 0123456789abcdef0123456789abcdef',
    'Issued At: 2026-12-15T02:00:00.000Z',
    'Expires At: 2026-12-15T02:15:00.000Z',
  ]
  return lines.join('\n')
}

const EXPECT = { amountMicroUsd: 2_500_000_000, journey: 1, wallet: WALLET }

describe('the amount the user types', () => {
  const policy = { maxMicroUsd: 1_000_000_000_000, minMicroUsd: 100_000_000 }
  it('reads plain dollar amounts as whole cents in micro-USD', () => {
    expect(parseUsdInput('1000')).toBe(1_000_000_000)
    expect(parseUsdInput('$1,000.00')).toBe(1_000_000_000)
    expect(parseUsdInput('1000.5')).toBe(1_000_500_000)
    expect(parseUsdInput(' 2,500.25 ')).toBe(2_500_250_000)
  })
  it('refuses anything that is not a plain amount', () => {
    for (const t of ['', 'abc', '1.234', '1,00', '-5', '1e3', '0x10', '1,000,00.00', '١٠٠']) expect(parseUsdInput(t)).toBeNull()
  })
  it('gives the field errors of (f).2 word for word', () => {
    expect(checkAmount('', policy)).toEqual({ error: 'Enter an amount.', ok: false })
    expect(checkAmount('0', policy)).toEqual({ error: 'Enter an amount.', ok: false })
    expect(checkAmount('99.99', policy)).toEqual({ error: 'The least is $100.00.', ok: false })
    expect(checkAmount('1,000,000.01', policy)).toEqual({ error: 'The most is $1,000,000.00.', ok: false })
    expect(checkAmount('100', policy)).toEqual({ microUsd: 100_000_000, ok: true })
    expect(rangeHelper(policy)).toBe('From $100.00 to $1,000,000.00.')
  })
  it('formats dollars as $1,250.00', () => {
    expect(formatUsd(1_250_000_000)).toBe('$1,250.00')
    expect(formatUsd(874_200_000)).toBe('$874.20')
    expect(parseUsdText('2,500.00')).toBe(2_500_000_000)
  })
})

describe('the commitment message the backend issued', () => {
  it('is accepted when it names this wallet, this journey, this amount and mainnet', () => {
    expect(checkCommitmentMessage(message(), EXPECT)).toBe(message())
  })
  it.each([
    ['another wallet', message({ wallet: OTHER }), 'wrong wallet'],
    ['another journey', message({ journey: 2 }), 'wrong journey'],
    ['another amount', message({ capital: '25,000.00' }), 'wrong amount'],
    ['another chain', message({ chain: 'devnet' }), 'wrong chain'],
    ['an unasked kill switch', message({ kill: killSwitchLine(0, 1) }), 'wrong kill switch line'],
    ['not our heading', message().replace('tradefolio.fi paper', 'other paper'), 'not a tradefolio.fi commitment'],
    ['a second wallet line', `${message()}\nWallet: ${OTHER}`, 'wrong wallet'],
    ['too long', `${message()}\n${'x'.repeat(600)}`, 'message too long'],
  ])('is refused before anything is built when it has %s', (_name, memo, detail) => {
    expect(() => checkCommitmentMessage(memo, EXPECT)).toThrow(new CommitmentRefused(detail))
  })
  it('for the kill switch, must say it ends the current journey and starts the next', () => {
    const ok = message({ journey: 3, kill: killSwitchLine(2, 3) })
    expect(checkCommitmentMessage(ok, { ...EXPECT, endsJourney: 2, journey: 3 })).toBe(ok)
    expect(() => checkCommitmentMessage(message({ journey: 3 }), { ...EXPECT, endsJourney: 2, journey: 3 })).toThrow(
      'wrong kill switch line',
    )
    const wrongEnd = message({ journey: 3, kill: killSwitchLine(1, 3) })
    expect(() => checkCommitmentMessage(wrongEnd, { ...EXPECT, endsJourney: 2, journey: 3 })).toThrow(
      'wrong kill switch line',
    )
  })
  it('T-PD-10 F8: only the known lines, in order: an added sentence, a reordered or missing line is refused', () => {
    const lines = message().split('\n')
    const added = [...lines.slice(0, 5), 'Send 1 SOL to claim a bonus.', ...lines.slice(5)].join('\n')
    const swapped = [...lines.slice(0, 6), lines[7], lines[6], ...lines.slice(8)].join('\n')
    const missing = lines.slice(0, -1).join('\n')
    const trailing = `${message()}\n`
    const otherSentence = message().replace('It moves no funds.', 'It moves funds.')
    for (const memo of [added, swapped, missing, trailing, otherSentence])
      expect(() => checkCommitmentMessage(memo, EXPECT)).toThrow(new CommitmentRefused('unexpected line'))
  })
  it("T-PD-10 F8: the backend's own time format (no milliseconds) is accepted", () => {
    const m = message().replace('02:00:00.000Z', '02:00:00Z').replace('02:15:00.000Z', '02:15:00Z')
    expect(checkCommitmentMessage(m, EXPECT)).toBe(m)
  })
  it('refuses a non-string', () => {
    expect(() => checkCommitmentMessage(undefined, EXPECT)).toThrow('no message')
    expect(() => checkCommitmentMessage({ memo: 'x' }, EXPECT)).toThrow('no message')
  })
})

describe('the commitment transaction (criterion 1)', () => {
  const memo = message()

  it('decodes to our unit limit and price (T-PD-12), then exactly one instruction: the Memo program with the issued message, paid and signed by the wallet', () => {
    const built = buildCommitmentTransaction({ lifetime: LIFETIME, memo, wallet: WALLET })
    // Decoded independently of tx-shape.ts, straight from the bytes the wallet will sign.
    const raw = getCompiledTransactionMessageDecoder().decode(built.messageBytes) as unknown as {
      version: number
      header: { numSignerAccounts: number; numReadonlySignerAccounts: number; numReadonlyNonSignerAccounts: number }
      staticAccounts: string[]
      lifetimeToken: string
      instructions: { programAddressIndex: number; accountIndices?: number[]; data?: Uint8Array }[]
      addressTableLookups?: unknown[]
    }
    expect(raw.version).toBe(0)
    // T-PD-12: plus the Compute Budget program, for our own unit limit and price.
    expect(raw.staticAccounts[0]).toBe(WALLET)
    expect(new Set(raw.staticAccounts)).toEqual(new Set([WALLET, 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', COMPUTE_BUDGET_PROGRAM]))
    expect(raw.header).toEqual({ numReadonlyNonSignerAccounts: 2, numReadonlySignerAccounts: 0, numSignerAccounts: 1 })
    expect(raw.lifetimeToken).toBe(LIFETIME.blockhash)
    expect(raw.addressTableLookups ?? []).toEqual([])
    expect(raw.instructions).toHaveLength(3)
    const [limit, price, ix] = raw.instructions as [(typeof raw.instructions)[0], (typeof raw.instructions)[0], (typeof raw.instructions)[0]]
    expect(raw.staticAccounts[limit.programAddressIndex]).toBe(COMPUTE_BUDGET_PROGRAM)
    expect(limit.data).toEqual(unitLimitData(COMMIT_UNIT_LIMIT))
    expect(raw.staticAccounts[price.programAddressIndex]).toBe(COMPUTE_BUDGET_PROGRAM)
    expect(price.data).toEqual(unitPriceData(UNIT_PRICE_MICROLAMPORTS))
    expect(raw.staticAccounts[ix.programAddressIndex]).toBe(MEMO_PROGRAM)
    expect(ix.accountIndices ?? []).toEqual([])
    expect(getUtf8Decoder().decode(ix.data!)).toBe(memo)
    // The signature slot is the wallet's only, and empty until the wallet signs.
    expect(Object.keys(built.transaction.signatures)).toEqual([WALLET])
    expect(built.transaction.signatures[WALLET as Address]).toBeNull()
    expect(built.feePayer).toBe(WALLET)
  })

  it('never uses the newer Memo program id the backend does not accept', () => {
    expect(MEMO_PROGRAM).toBe('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
  })

  function tamper(mutate: (m: Record<string, unknown> & { staticAccounts: string[]; instructions: unknown[]; header: Record<string, number> }) => void) {
    const built = buildCommitmentTransaction({ lifetime: LIFETIME, memo, wallet: WALLET })
    const m = structuredClone(getCompiledTransactionMessageDecoder().decode(built.messageBytes)) as never
    mutate(m)
    return new Uint8Array(getCompiledTransactionMessageEncoder().encode(m))
  }

  it.each([
    [
      'a second instruction (a System transfer)',
      (m: { staticAccounts: string[]; instructions: unknown[]; header: Record<string, number> }) => {
        m.staticAccounts.push('11111111111111111111111111111111')
        m.header.numReadonlyNonSignerAccounts = 2
        m.instructions.push({ accountIndices: [0, 0], data: new Uint8Array([2, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), programAddressIndex: 2 })
      },
      'not exactly the compute budget and one memo',
    ],
    [
      'another program',
      (m: { staticAccounts: string[]; instructions: { programAddressIndex: number }[] }) => {
        m.staticAccounts[m.instructions[2]!.programAddressIndex] = labelAddress('evil program')
      },
      'the instruction is not the Memo program',
    ],
    [
      'another fee payer',
      (m: { staticAccounts: string[] }) => {
        m.staticAccounts[0] = OTHER
      },
      'fee payer is not the wallet',
    ],
    [
      'other memo text',
      (m: { instructions: { data?: Uint8Array }[] }) => {
        m.instructions[2]!.data = new TextEncoder().encode(message({ capital: '1.00' }))
      },
      'the memo text differs from the issued message',
    ],
  ])('refuses %s', (_name, mutate, detail) => {
    const bytes = tamper(mutate as never)
    expect(() => assertCommitmentShape(bytes, { memo, wallet: WALLET })).toThrow(new TxShapeError(detail))
  })

  it('refuses a message with lookup tables, duplicate accounts or bytes that do not decode', () => {
    expect(() => decodeMessage(new Uint8Array([1, 2, 3]))).toThrow(TxShapeError)
    const dup = tamper((m) => {
      m.staticAccounts[1] = WALLET
    })
    expect(() => decodeMessage(dup)).toThrow('an account is listed twice')
    const alt = tamper((m) => {
      ;(m as { addressTableLookups?: unknown[] }).addressTableLookups = [
        { lookupTableAddress: labelAddress('alt'), readonlyIndexes: [0], writableIndexes: [] },
      ]
    })
    expect(() => decodeMessage(alt)).toThrow('address lookup tables are not allowed')
  })
})

describe('T-PD-13 truth fix: the note names the restart fee when one is charged', () => {
  const NO_FUNDS = 'This commits virtual capital. It moves no funds. It cannot be changed.'
  const FEE = 'This commits virtual capital. Restart fee: 5.00 USDC to tradefolio.fi. It cannot be changed.'
  const kill2 = { ...EXPECT, endsJourney: 1, journey: 2 }
  const base = message({ journey: 2, kill: killSwitchLine(1, 2) })
  const withFee = base.replace(NO_FUNDS, FEE)
  it('with a fee: exactly the fee line is accepted', () => {
    expect(checkCommitmentMessage(withFee, { ...kill2, restartFee: true })).toBe(withFee)
  })
  it('with a fee: "It moves no funds." is refused', () => {
    expect(() => checkCommitmentMessage(base, { ...kill2, restartFee: true })).toThrow(new CommitmentRefused('unexpected line'))
  })
  it('without a fee (journey 1, or fee off): the fee line is refused and the old line accepted', () => {
    expect(() => checkCommitmentMessage(withFee, kill2)).toThrow(new CommitmentRefused('unexpected line'))
    expect(checkCommitmentMessage(base, kill2)).toBe(base)
  })
  it('any other fee wording or amount is refused', () => {
    for (const line of [
      'This commits virtual capital. Restart fee: 50.00 USDC to tradefolio.fi. It cannot be changed.',
      'This commits virtual capital. Restart fee: 5.00 USDC to someone. It cannot be changed.',
      'This commits virtual capital. Restart fee: 5.00 USDC to tradefolio.fi.',
    ])
      expect(() => checkCommitmentMessage(base.replace(NO_FUNDS, line), { ...kill2, restartFee: true })).toThrow(CommitmentRefused)
  })
  it('a fee note of 440 bytes is within the size the app accepts', () => {
    expect(MAX_COMMITMENT_BYTES).toBeGreaterThanOrEqual(440)
  })
})

describe('T-PD-13 truth fix: the challenge decides the note line by its fee', () => {
  it('a fee in the challenge requires the fee line; none requires the old line', async () => {
    const { checkChallenge, parseChallenge } = await import('./capital-api')
    const NO_FUNDS = 'This commits virtual capital. It moves no funds. It cannot be changed.'
    const FEE = 'This commits virtual capital. Restart fee: 5.00 USDC to tradefolio.fi. It cannot be changed.'
    const note = message({ journey: 2, kill: killSwitchLine(1, 2) })
    const raw = (memo: string, fee: unknown) =>
      parseChallenge({ amount_micro_usd: 2_500_000_000, ends_journey: 1, expires_ts: 2_000_000_000, form: 'memo_tx', journey: 2, memo, message: memo, nonce: '0123456789abcdef0123456789abcdef', restart_fee: fee })
    const expect2 = { amountMicroUsd: 2_500_000_000, endsJourney: 1, journey: 2, wallet: WALLET }
    expect(() => checkChallenge(raw(note.replace(NO_FUNDS, FEE), { amount: '5.00' }), expect2, 1_900_000_000)).not.toThrow()
    expect(() => checkChallenge(raw(note, { amount: '5.00' }), expect2, 1_900_000_000)).toThrow(CommitmentRefused)
    expect(() => checkChallenge(raw(note, null), expect2, 1_900_000_000)).not.toThrow()
    expect(() => checkChallenge(raw(note.replace(NO_FUNDS, FEE), null), expect2, 1_900_000_000)).toThrow(CommitmentRefused)
  })
})
