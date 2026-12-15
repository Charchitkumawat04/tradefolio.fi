// The paper-capital commitment transaction (T-PD-04 criterion 1): our compute budget (T-PD-12), then one SPL Memo, carrying
// the commitment message exactly as the backend issued it. The fee payer, and the only signer, is the user's wallet.
// No transfer and no other program. The message is checked first: it must be a tradefolio.fi commitment naming this
// wallet, the journey and the amount the user chose, so a wrong server answer cannot make the wallet write anything else.
// Pure; no React imports.

import {
  address,
  appendTransactionMessageInstruction,
  appendTransactionMessageInstructions,
  type Blockhash,
  compileTransaction,
  createTransactionMessage,
  getUtf8Encoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Transaction,
} from '@solana/kit'
import { getAddMemoInstruction, LEGACY_MEMO_PROGRAM_ADDRESS_V3 } from '@solana-program/memo'

import { COMMIT_UNIT_LIMIT, COMPUTE_BUDGET_PROGRAM, computeBudgetInstructions, RESTART_UNIT_LIMIT } from './compute-budget'
import { RESTART_FEE_BASE_UNITS, type RestartFee } from './restart-fee'
import { assertUsdcTransfer, usdcTransferInstructions, type UsdcTransfer } from './token-transfer'
import { bytesEqual, decodeMessage, type PlainInstruction, TxShapeError } from './tx-shape'

/**
 * The SPL Memo program the backend accepts (MemoSq4g…). `@solana-program/memo` 0.15 defaults to a newer program id that
 * the backend does not accept, so the id is always passed explicitly.
 */
export const MEMO_PROGRAM: string = LEGACY_MEMO_PROGRAM_ADDRESS_V3
export const COMMITMENT_HEADING = 'tradefolio.fi paper capital commitment'
/** The backend's message is at most 400 bytes; anything much longer is not one of ours. */
export const MAX_COMMITMENT_BYTES = 512

export interface Lifetime {
  blockhash: string
  lastValidBlockHeight: bigint
}

export interface BuiltTransaction {
  transaction: Transaction
  /** The exact bytes the wallet must sign. */
  messageBytes: Uint8Array
  feePayer: string
  blockhash: string
  lastValidBlockHeight: bigint
}

export class CommitmentRefused extends Error {
  constructor(public readonly detail: string) {
    super(`commitment refused: ${detail}`)
    this.name = 'CommitmentRefused'
  }
}

/** "2,500.00" → 2_500_000_000 micro-USD; null when the text is not a plain dollar amount with cents. */
export function parseUsdText(text: string): number | null {
  if (!/^\d{1,3}(,\d{3})*\.\d{2}$/.test(text)) return null
  const cents = Number(text.replace(/[,.]/g, ''))
  return Number.isSafeInteger(cents * 10_000) ? cents * 10_000 : null
}

/**
 * The message the backend issued, checked against what the user asked for: our heading, this wallet, this journey and
 * this amount, each on its own line, and a sane size. Returns the message unchanged.
 */
export function checkCommitmentMessage(
  memo: unknown,
  expect: {
    wallet: string
    journey: number
    amountMicroUsd: number
    endsJourney?: number | null
    /** T-PD-13: the challenge carries a restart fee, so the note must name it (and never say it moves no funds). */
    restartFee?: boolean
  },
): string {
  if (typeof memo !== 'string' || memo.length === 0) throw new CommitmentRefused('no message')
  if (getUtf8Encoder().encode(memo).length > MAX_COMMITMENT_BYTES) throw new CommitmentRefused('message too long')
  const lines = memo.split('\n')
  if (lines[0] !== COMMITMENT_HEADING) throw new CommitmentRefused('not a tradefolio.fi commitment')
  const count = (prefix: string) => lines.filter((l) => l.startsWith(prefix)).length
  if (count('Wallet: ') !== 1 || !lines.includes(`Wallet: ${expect.wallet}`)) throw new CommitmentRefused('wrong wallet')
  if (count('Journey: ') !== 1 || !lines.includes(`Journey: ${expect.journey}`))
    throw new CommitmentRefused('wrong journey')
  const capital = lines.filter((l) => l.startsWith('Capital: '))
  const m = capital.length === 1 ? /^Capital: (\S+) USD \(virtual\)$/.exec(capital[0] as string) : null
  if (!m || parseUsdText(m[1] as string) !== expect.amountMicroUsd) throw new CommitmentRefused('wrong amount')
  if (count('Chain ID: ') !== 1 || !lines.includes('Chain ID: mainnet')) throw new CommitmentRefused('wrong chain')
  // A kill switch names the journey it ends; a first commitment names none.
  const kill = lines.filter((l) => l.startsWith('Kill switch: '))
  const ends = expect.endsJourney ?? null
  if (ends === null ? kill.length !== 0 : kill.length !== 1 || kill[0] !== killSwitchLine(ends, expect.journey))
    throw new CommitmentRefused('wrong kill switch line')
  // T-PD-10 F8: nothing else, and in this order (the backend's commitmentMessage): no added text is ever signed.
  const shape: RegExp[] = [
    /^tradefolio\.fi paper capital commitment$/,
    /^Wallet: \S+$/,
    /^Journey: \d+$/,
    /^Capital: \S+ USD \(virtual\)$/,
    expect.restartFee ? RESTART_FEE_LINE : NO_FUNDS_LINE,
    ...(ends === null ? [] : [/^Kill switch: /]),
    /^Chain ID: mainnet$/,
    /^Nonce: [0-9a-f]{32}$/,
    ISO_LINE('Issued At'),
    ISO_LINE('Expires At'),
  ]
  if (lines.length !== shape.length || !shape.every((re, i) => re.test(lines[i] as string)))
    throw new CommitmentRefused('unexpected line')
  return memo
}

/** T-PD-12: the first two instructions are exactly our unit limit and our unit price, with no accounts. */
export function assertOwnComputeBudget(ixs: PlainInstruction[], units: number): void {
  const want = computeBudgetInstructions(units)
  for (let k = 0; k < 2; k++) {
    const ix = ixs[k]
    if (!ix || ix.program !== COMPUTE_BUDGET_PROGRAM || ix.accounts.length !== 0 || !bytesEqual(ix.data, new Uint8Array(want[k]!.data!)))
      throw new TxShapeError('compute budget')
  }
}

/** The fixed fifth line: journey 1, and any restart without a fee. */
const NO_FUNDS_LINE = /^This commits virtual capital\. It moves no funds\. It cannot be changed\.$/
/** T-PD-13 (EL2's contract note): the fifth line of a note whose transaction pays the 5 USDC restart fee. */
const RESTART_FEE_LINE = /^This commits virtual capital\. Restart fee: 5\.00 USDC to tradefolio\.fi\. It cannot be changed\.$/

const ISO_LINE = (name: string) => new RegExp(`^${name}: \\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{3})?Z$`)

export function killSwitchLine(ends: number, starts: number): string {
  return `Kill switch: this ends journey ${ends} and starts journey ${starts}.`
}

/** T-PD-13: with `fee` (journey 2 and later), the 5 USDC restart fee goes in the same transaction, before the note. */
export function buildCommitmentTransaction(input: {
  wallet: string
  memo: string
  lifetime: Lifetime
  fee?: RestartFee | null
}): BuiltTransaction {
  const fee = input.fee ?? null
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(input.wallet), m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: input.lifetime.blockhash as Blockhash, lastValidBlockHeight: input.lifetime.lastValidBlockHeight },
        m,
      ),
    // T-PD-12: our own unit limit and price first, so a wallet has less reason to add its own.
    (m) => appendTransactionMessageInstructions(computeBudgetInstructions(fee ? RESTART_UNIT_LIMIT : COMMIT_UNIT_LIMIT), m),
    (m) => appendTransactionMessageInstructions(fee ? usdcTransferInstructions(feeTransfer(input.wallet, fee)) : [], m),
    (m) =>
      appendTransactionMessageInstruction(
        getAddMemoInstruction({ memo: input.memo }, { programAddress: address(MEMO_PROGRAM) }),
        m,
      ),
  )
  const transaction = compileTransaction(message)
  const built: BuiltTransaction = {
    blockhash: input.lifetime.blockhash,
    feePayer: input.wallet,
    lastValidBlockHeight: input.lifetime.lastValidBlockHeight,
    messageBytes: new Uint8Array(transaction.messageBytes),
    transaction,
  }
  assertCommitmentShape(built.messageBytes, { fee, memo: input.memo, wallet: input.wallet })
  return built
}

const feeTransfer = (wallet: string, fee: RestartFee): UsdcTransfer => ({ ...fee, wallet })

/**
 * Exactly: fee payer = the wallet, the only signer; our unit limit and unit price (T-PD-12); with `fee` (T-PD-13), the
 * idempotent create of the recipient's USDC account and one transferChecked of exactly 5 USDC; then one Memo
 * instruction with no accounts whose data is the memo.
 */
export function assertCommitmentShape(
  messageBytes: Uint8Array,
  expect: { wallet: string; memo: string; fee?: RestartFee | null },
): void {
  const fee = expect.fee ?? null
  const msg = decodeMessage(messageBytes)
  if (msg.feePayer !== expect.wallet) throw new TxShapeError('fee payer is not the wallet')
  if (msg.signers.length !== 1) throw new TxShapeError('more than one signer')
  if (msg.instructions.length !== (fee ? 5 : 3)) throw new TxShapeError('not exactly the compute budget and one memo')
  assertOwnComputeBudget(msg.instructions, fee ? RESTART_UNIT_LIMIT : COMMIT_UNIT_LIMIT)
  if (fee) {
    if (fee.amount !== RESTART_FEE_BASE_UNITS) throw new TxShapeError('restart fee amount')
    assertUsdcTransfer(msg.instructions[2], msg.instructions[3], feeTransfer(expect.wallet, fee))
  }
  const ix = msg.instructions[fee ? 4 : 2]!
  if (ix.program !== MEMO_PROGRAM) throw new TxShapeError('the instruction is not the Memo program')
  if (ix.accounts.length !== 0) throw new TxShapeError('the memo names accounts')
  if (!bytesEqual(ix.data, new Uint8Array(getUtf8Encoder().encode(expect.memo))))
    throw new TxShapeError('the memo text differs from the issued message')
}
