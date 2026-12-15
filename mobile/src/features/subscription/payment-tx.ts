// The 12 USDC payment (T-PD-04 criterion 3), built from checked instructions only (instructions.ts): our compute budget
// (T-PD-12), an idempotent
// create of the recipient's USDC account, one transferChecked of exactly the instructed amount of the pinned mint
// (6 decimals) from the wallet's own USDC account to the recipient's, and a memo carrying the one-time reference.
// Nothing else: no System transfer, no other program, no lookup table. The fee payer and only signer is the wallet.
// The built bytes are decoded and checked against that shape before the wallet is asked. Pure; no React imports.

import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  type Blockhash,
  compileTransaction,
  createTransactionMessage,
  getU64Encoder,
  getUtf8Encoder,
  type Instruction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit'

import { computeBudgetInstructions, PAY_UNIT_LIMIT } from '@/features/capital/compute-budget'
import { assertOwnComputeBudget, MEMO_PROGRAM, type BuiltTransaction, type Lifetime } from '@/features/capital/memo-tx'
import { bytesEqual, decodeMessage, type PlainAccount, TxShapeError } from '@/features/capital/tx-shape'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import type { PaymentInstructions } from './instructions'

export { MEMO_PROGRAM }
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const ASSOCIATED_TOKEN_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
export const SYSTEM_PROGRAM = '11111111111111111111111111111111'
const CREATE_IDEMPOTENT = 1
const TRANSFER_CHECKED = 12

export function transferCheckedData(amount: bigint, decimals: number): Uint8Array {
  const out = new Uint8Array(10)
  out[0] = TRANSFER_CHECKED
  out.set(new Uint8Array(getU64Encoder().encode(amount)), 1)
  out[9] = decimals
  return out
}

export async function buildPaymentTransaction(input: {
  wallet: string
  instructions: PaymentInstructions
  lifetime: Lifetime
}): Promise<BuiltTransaction> {
  const { wallet, instructions: i } = input
  const source = await deriveAssociatedTokenAddress(wallet, i.mint)
  const ixs: Instruction[] = [
    // T-PD-12: our own unit limit and price first, so a wallet has less reason to add its own.
    ...computeBudgetInstructions(PAY_UNIT_LIMIT),
    {
      accounts: [
        { address: address(wallet), role: AccountRole.WRITABLE_SIGNER },
        { address: address(i.recipientTokenAccount), role: AccountRole.WRITABLE },
        { address: address(i.recipient), role: AccountRole.READONLY },
        { address: address(i.mint), role: AccountRole.READONLY },
        { address: address(SYSTEM_PROGRAM), role: AccountRole.READONLY },
        { address: address(TOKEN_PROGRAM), role: AccountRole.READONLY },
      ],
      data: new Uint8Array([CREATE_IDEMPOTENT]),
      programAddress: address(ASSOCIATED_TOKEN_PROGRAM),
    },
    {
      accounts: [
        { address: source, role: AccountRole.WRITABLE },
        { address: address(i.mint), role: AccountRole.READONLY },
        { address: address(i.recipientTokenAccount), role: AccountRole.WRITABLE },
        { address: address(wallet), role: AccountRole.READONLY_SIGNER },
      ],
      data: transferCheckedData(i.amount, i.decimals),
      programAddress: address(TOKEN_PROGRAM),
    },
    { data: new Uint8Array(getUtf8Encoder().encode(i.memo)), programAddress: address(MEMO_PROGRAM) },
  ]
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(wallet), m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: input.lifetime.blockhash as Blockhash, lastValidBlockHeight: input.lifetime.lastValidBlockHeight },
        m,
      ),
    (m) => appendTransactionMessageInstructions(ixs, m),
  )
  const transaction = compileTransaction(message)
  const messageBytes = new Uint8Array(transaction.messageBytes)
  assertPaymentShape(messageBytes, { instructions: i, source, wallet })
  return {
    blockhash: input.lifetime.blockhash,
    feePayer: wallet,
    lastValidBlockHeight: input.lifetime.lastValidBlockHeight,
    messageBytes,
    transaction,
  }
}

const sameAccounts = (got: PlainAccount[], want: [string, boolean, boolean][]) =>
  got.length === want.length &&
  got.every((a, k) => a.address === want[k]![0] && a.writable === want[k]![1] && a.signer === want[k]![2])

/** Exactly our compute budget (T-PD-12), then the three instructions above, in order, for these instructions and this wallet. Throws TxShapeError. */
export function assertPaymentShape(
  messageBytes: Uint8Array,
  expect: { wallet: string; source: string; instructions: PaymentInstructions },
): void {
  const i = expect.instructions
  const msg = decodeMessage(messageBytes)
  if (msg.feePayer !== expect.wallet) throw new TxShapeError('fee payer is not the wallet')
  if (msg.signers.length !== 1) throw new TxShapeError('more than one signer')
  if (msg.instructions.length !== 5) throw new TxShapeError('not exactly three instructions')
  assertOwnComputeBudget(msg.instructions, PAY_UNIT_LIMIT)
  const [create, transfer, memo] = msg.instructions.slice(2) as [
    (typeof msg.instructions)[0],
    (typeof msg.instructions)[0],
    (typeof msg.instructions)[0],
  ]

  if (transfer.program !== TOKEN_PROGRAM) throw new TxShapeError('transfer program')
  if (!bytesEqual(transfer.data, transferCheckedData(i.amount, i.decimals))) throw new TxShapeError('transfer data')
  if (
    !sameAccounts(transfer.accounts, [
      [expect.source, true, false],
      [i.mint, false, false],
      [i.recipientTokenAccount, true, false],
      // Roles are per message: the wallet is the fee payer, so it is a writable signer everywhere it appears.
      [expect.wallet, true, true],
    ])
  )
    throw new TxShapeError('transfer accounts')

  if (memo.program !== MEMO_PROGRAM || memo.accounts.length !== 0) throw new TxShapeError('memo')
  if (!bytesEqual(memo.data, new Uint8Array(getUtf8Encoder().encode(i.memo)))) throw new TxShapeError('memo')

  if (create.program !== ASSOCIATED_TOKEN_PROGRAM) throw new TxShapeError('create program')
  if (!bytesEqual(create.data, new Uint8Array([CREATE_IDEMPOTENT]))) throw new TxShapeError('create data')
  if (
    !sameAccounts(create.accounts, [
      [expect.wallet, true, true],
      [i.recipientTokenAccount, true, false],
      [i.recipient, false, false],
      [i.mint, false, false],
      [SYSTEM_PROGRAM, false, false],
      [TOKEN_PROGRAM, false, false],
    ])
  )
    throw new TxShapeError('create accounts')
}
