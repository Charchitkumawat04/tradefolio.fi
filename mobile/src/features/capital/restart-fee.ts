// T-PD-13: the 5 USDC restart fee (founder decision, 2026-12-15). Journey 1 is free; a kill-switch restart (journey 2 and
// later) carries, in the same transaction as its note, one transferChecked of exactly 5 USDC to tradefolio.fi's USDC
// account. The challenge states the fee; the app checks every part of it before the wallet opens, so a wrong or hostile
// answer cannot make it pay anything else. Pure; no React imports.

import { isAcceptableRecipient, PINNED_DECIMALS, PINNED_MINT } from '@/features/subscription/instructions'
import { isPinnedPayee } from '@/features/subscription/payee'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

/** The only restart fee the app pays: 5 USDC, in base units (6 decimals). */
export const RESTART_FEE_BASE_UNITS = 5_000_000n
export const RESTART_FEE_TEXT = '5 USDC'

export interface RestartFee {
  amount: bigint
  decimals: number
  mint: string
  recipient: string
  /** The recipient's own USDC account, derived here. */
  recipientTokenAccount: string
  /** The wallet's own USDC account, derived here. */
  source: string
}

/** The server asked for a fee the app does not pay. Nothing is built and the wallet is not opened. */
export class RestartFeeRefused extends Error {
  constructor(public readonly detail: string) {
    super(`restart fee refused: ${detail}`)
    this.name = 'RestartFeeRefused'
  }
}

/** The challenge's `restart_fee`, checked: null when there is none (journey 1, or the fee switched off). */
export async function checkRestartFee(
  raw: unknown,
  ctx: { wallet: string; journey: number; /** T-PD-14 P1.3: default, the build's pin. */ payeeSha256?: string | null },
): Promise<RestartFee | null> {
  const stop = (detail: string): never => {
    throw new RestartFeeRefused(detail)
  }
  if (raw === null || raw === undefined) return null
  if (ctx.journey < 2) stop('journey 1 is free')
  if (typeof raw !== 'object') stop('shape')
  const o = raw as Record<string, unknown>
  if (o.base_units !== RESTART_FEE_BASE_UNITS.toString()) stop('amount')
  if (o.amount !== '5.00') stop('amount')
  if (o.currency !== 'USDC') stop('currency')
  if (o.mint !== PINNED_MINT) stop('mint')
  if (o.decimals !== PINNED_DECIMALS) stop('decimals')
  if (!isAcceptableRecipient(o.recipient, ctx.wallet)) stop('recipient')
  const recipient = o.recipient as string
  if (!(await isPinnedPayee(recipient, ctx.payeeSha256))) stop('payee')
  const recipientTokenAccount = await deriveAssociatedTokenAddress(recipient, PINNED_MINT)
  if (o.recipient_token_account !== recipientTokenAccount) stop('recipient token account')
  return {
    amount: RESTART_FEE_BASE_UNITS,
    decimals: PINNED_DECIMALS,
    mint: PINNED_MINT,
    recipient,
    recipientTokenAccount,
    source: await deriveAssociatedTokenAddress(ctx.wallet, PINNED_MINT),
  }
}
