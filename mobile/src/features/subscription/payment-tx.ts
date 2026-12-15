// The 12 USDC payment (T-PD-04 criterion 3), built from checked instructions only (instructions.ts): our compute budget
// (T-PD-12), an idempotent create of the recipient's USDC account, one transferChecked of exactly the instructed amount
// of the pinned mint (6 decimals) from the wallet's own USDC account to the recipient's (capital/token-transfer.ts,
// shared with the T-PD-13 restart fee), and a memo carrying the one-time reference. Nothing else: no System transfer, no
// other program, no lookup table. The fee payer and only signer is the wallet. The built bytes are decoded and checked
// against that shape before the wallet is asked. Pure; no React imports.

import {
  address,
  appendTransactionMessageInstructions,
  type Blockhash,
  compileTransaction,
  createTransactionMessage,
  getUtf8Encoder,
  type Instruction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit'

import { computeBudgetInstructions, PAY_UNIT_LIMIT } from '@/features/capital/compute-budget'
import { assertOwnComputeBudget, MEMO_PROGRAM, type BuiltTransaction, type Lifetime } from '@/features/capital/memo-tx'
import { assertUsdcTransfer, usdcTransferInstructions, type UsdcTransfer } from '@/features/capital/token-transfer'
import { bytesEqual, decodeMessage, TxShapeError } from '@/features/capital/tx-shape'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import type { PaymentInstructions } from './instructions'

export { MEMO_PROGRAM }
export { ASSOCIATED_TOKEN_PROGRAM, SYSTEM_PROGRAM, TOKEN_PROGRAM, transferCheckedData } from '@/features/capital/token-transfer'

const transferOf = (wallet: string, source: string, i: PaymentInstructions): UsdcTransfer => ({
  amount: i.amount,
  decimals: i.decimals,
  mint: i.mint,
  recipient: i.recipient,
  recipientTokenAccount: i.recipientTokenAccount,
  source,
  wallet,
})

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
    ...usdcTransferInstructions(transferOf(wallet, source, i)),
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
  const [create, transfer, memo] = msg.instructions.slice(2)
  assertUsdcTransfer(create, transfer, transferOf(expect.wallet, expect.source, i))
  if (memo!.program !== MEMO_PROGRAM || memo!.accounts.length !== 0) throw new TxShapeError('memo')
  if (!bytesEqual(memo!.data, new Uint8Array(getUtf8Encoder().encode(i.memo)))) throw new TxShapeError('memo')
}
