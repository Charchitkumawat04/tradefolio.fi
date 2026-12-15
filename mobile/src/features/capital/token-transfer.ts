// One USDC transfer as the app builds it, shared by the subscription payment (T-PD-04) and the restart fee (T-PD-13):
// an idempotent create of the recipient's USDC account, then one transferChecked of exactly `amount` of the pinned mint
// from the wallet's own USDC account to the recipient's. Built here and checked here, on what was built and on what the
// wallet returned. Pure; no React imports.

import { AccountRole, address, getU64Encoder, type Instruction } from '@solana/kit'

import { bytesEqual, type PlainAccount, type PlainInstruction, TxShapeError } from './tx-shape'

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const ASSOCIATED_TOKEN_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
export const SYSTEM_PROGRAM = '11111111111111111111111111111111'
const CREATE_IDEMPOTENT = 1
const TRANSFER_CHECKED = 12

export interface UsdcTransfer {
  wallet: string
  /** The wallet's own USDC account. */
  source: string
  recipient: string
  recipientTokenAccount: string
  mint: string
  amount: bigint
  decimals: number
}

export function transferCheckedData(amount: bigint, decimals: number): Uint8Array {
  const out = new Uint8Array(10)
  out[0] = TRANSFER_CHECKED
  out.set(new Uint8Array(getU64Encoder().encode(amount)), 1)
  out[9] = decimals
  return out
}

/** [create the recipient's USDC account if missing, transferChecked]. */
export function usdcTransferInstructions(t: UsdcTransfer): Instruction[] {
  return [
    {
      accounts: [
        { address: address(t.wallet), role: AccountRole.WRITABLE_SIGNER },
        { address: address(t.recipientTokenAccount), role: AccountRole.WRITABLE },
        { address: address(t.recipient), role: AccountRole.READONLY },
        { address: address(t.mint), role: AccountRole.READONLY },
        { address: address(SYSTEM_PROGRAM), role: AccountRole.READONLY },
        { address: address(TOKEN_PROGRAM), role: AccountRole.READONLY },
      ],
      data: new Uint8Array([CREATE_IDEMPOTENT]),
      programAddress: address(ASSOCIATED_TOKEN_PROGRAM),
    },
    {
      accounts: [
        { address: address(t.source), role: AccountRole.WRITABLE },
        { address: address(t.mint), role: AccountRole.READONLY },
        { address: address(t.recipientTokenAccount), role: AccountRole.WRITABLE },
        { address: address(t.wallet), role: AccountRole.READONLY_SIGNER },
      ],
      data: transferCheckedData(t.amount, t.decimals),
      programAddress: address(TOKEN_PROGRAM),
    },
  ]
}

const sameAccounts = (got: PlainAccount[], want: [string, boolean, boolean][]) =>
  got.length === want.length &&
  got.every((a, k) => a.address === want[k]![0] && a.writable === want[k]![1] && a.signer === want[k]![2])

/** Exactly the two instructions above, decoded. Throws TxShapeError. */
export function assertUsdcTransfer(create: PlainInstruction | undefined, transfer: PlainInstruction | undefined, t: UsdcTransfer): void {
  if (!create || !transfer) throw new TxShapeError('transfer missing')
  if (transfer.program !== TOKEN_PROGRAM) throw new TxShapeError('transfer program')
  if (!bytesEqual(transfer.data, transferCheckedData(t.amount, t.decimals))) throw new TxShapeError('transfer data')
  if (
    !sameAccounts(transfer.accounts, [
      [t.source, true, false],
      [t.mint, false, false],
      [t.recipientTokenAccount, true, false],
      // Roles are per message: the wallet is the fee payer, so it is a writable signer everywhere it appears.
      [t.wallet, true, true],
    ])
  )
    throw new TxShapeError('transfer accounts')

  if (create.program !== ASSOCIATED_TOKEN_PROGRAM) throw new TxShapeError('create program')
  if (!bytesEqual(create.data, new Uint8Array([CREATE_IDEMPOTENT]))) throw new TxShapeError('create data')
  if (
    !sameAccounts(create.accounts, [
      [t.wallet, true, true],
      [t.recipientTokenAccount, true, false],
      [t.recipient, false, false],
      [t.mint, false, false],
      [SYSTEM_PROGRAM, false, false],
      [TOKEN_PROGRAM, false, false],
    ])
  )
    throw new TxShapeError('create accounts')
}
