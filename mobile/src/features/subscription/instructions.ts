// The backend's payment instructions (T-PD-03, GET /v1/subscription/payment-instructions; one intent per purchase since
// T-PD-05), checked before anything is shown as payable or built (T-PD-04 criteria 3 and 7). The recipient, the mint
// and the amount come from the backend at run time; the app pins the only mint it will pay in and a price ceiling, so a
// wrong or hostile answer cannot make it build anything else. Pure; no React imports.

import { getAddressEncoder, type Address } from '@solana/kit'

import { LIGHTHOUSE_PROGRAM } from '@/features/capital/compute-budget'
import { JUPITER_V6_PROGRAM } from '@/features/swap/jupiter-idl'
import { USDC_MINT } from '@/features/swap/tokens'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import { isPinnedPayee } from './payee'

/** The only mint the app pays in: native USDC on Solana (classic token program). */
export const PINNED_MINT = USDC_MINT
export const PINNED_DECIMALS = 6
/** T-PD-14 P1.3: the price, exactly: 12 USDC for 30 days, the founder's price (DISCIPLINE_BRIEF.md). */
export const SUBSCRIPTION_PRICE_BASE_UNITS = 12_000_000n
/** Kept for callers: the price is now exact, so the ceiling is the price. */
export const MAX_PRICE_BASE_UNITS = SUBSCRIPTION_PRICE_BASE_UNITS
export const PERIOD_DAYS = 30
export const MEMO_PREFIX = 'tradefolio.fi subscription '

export interface PaymentInstructions {
  recipient: string
  recipientTokenAccount: string
  mint: string
  decimals: number
  amount: bigint
  /** "12 USDC": written by the app from `amount`, never the server's text. */
  priceText: string
  /** "12.00", for the record kept on the phone. */
  amountDisplay: string
  reference: string
  memo: string
  referenceExpiresTs: number
}

/** "Payment stopped" ((e).3): the server's instructions do not match what the app accepts. Nothing is built or sent. */
export class PaymentStopped extends Error {
  constructor(public readonly detail: string) {
    super(`payment stopped: ${detail}`)
    this.name = 'PaymentStopped'
  }
}

const UINT = /^\d{1,20}$/

/**
 * T-PD-10 F5: public program ids and the mint itself can never be the recipient (USDC sent to their token account
 * would be stranded). The recipient is otherwise whatever the backend says (packet rule 7): the user reads "To, in
 * full" and the wallet's sheet.
 */
const NOT_A_RECIPIENT = new Set<string>([
  PINNED_MINT,
  '11111111111111111111111111111111', // System
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // Token
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', // Token-2022
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', // Associated Token
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', // Memo
  'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo', // Memo (v1)
  'ComputeBudget111111111111111111111111111111', // Compute Budget
  'AddressLookupTab1e1111111111111111111111111', // Address Lookup Table
  'BPFLoaderUpgradeab1e11111111111111111111111', // Upgradeable loader
  'BPFLoader2111111111111111111111111111111111', // Loader
  'Stake11111111111111111111111111111111111111', // Stake
  'Vote111111111111111111111111111111111111111', // Vote
  'SysvarRent111111111111111111111111111111111', // Rent sysvar
  'SysvarC1ock11111111111111111111111111111111', // Clock sysvar
  JUPITER_V6_PROGRAM, // T-PD-14 P1.3: the app's own known swap program
  LIGHTHOUSE_PROGRAM, // T-PD-17: a wallet's assertion program (T-PD-12), never a payee
])

function is32ByteAddress(v: unknown): v is string {
  if (typeof v !== 'string') return false
  try {
    return getAddressEncoder().encode(v as Address).length === 32
  } catch {
    return false
  }
}

/** A payee the app may pay (the subscription, and the T-PD-13 restart fee): an address, not the payer, no program id or mint. */
export function isAcceptableRecipient(v: unknown, wallet: string): v is string {
  return is32ByteAddress(v) && v !== wallet && !NOT_A_RECIPIENT.has(v)
}

/** Base units → "12.00" (two decimals at least, more only when needed). */
export function amountText(amount: bigint, decimals: number): string {
  const s = amount.toString().padStart(decimals + 1, '0')
  const whole = s.slice(0, s.length - decimals)
  let frac = s.slice(s.length - decimals).replace(/0+$/, '')
  if (frac.length < 2) frac = frac.padEnd(2, '0')
  return `${whole}.${frac}`
}

/** "12 USDC" as the design writes the price; "12.50 USDC" if it ever has cents. */
export function priceText(amount: bigint, decimals: number): string {
  const t = amountText(amount, decimals)
  return `${t.endsWith('.00') ? t.slice(0, -3) : t} USDC`
}

export async function checkInstructions(
  raw: unknown,
  ctx: { wallet: string; nowSec: number; /** T-PD-14 P1.3: default, the build's pin (payee.ts). */ payeeSha256?: string | null },
): Promise<PaymentInstructions> {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const stop = (detail: string): never => {
    throw new PaymentStopped(detail)
  }
  if (o.mint !== PINNED_MINT) stop('mint')
  if (o.token_symbol !== 'USDC') stop('token')
  if (o.decimals !== PINNED_DECIMALS) stop('decimals')
  if (typeof o.amount !== 'string' || !UINT.test(o.amount)) stop('amount')
  const amount = BigInt(o.amount as string)
  // T-PD-14 P1.3: exactly the price, not a ceiling.
  if (amount !== SUBSCRIPTION_PRICE_BASE_UNITS) stop('amount')
  const display = amountText(amount, PINNED_DECIMALS)
  if (o.amount_display !== undefined && o.amount_display !== display) stop('amount display')
  if (o.auto_renew !== false) stop('renewal')
  if (o.period_days !== PERIOD_DAYS) stop('period')
  if (!is32ByteAddress(o.reference)) stop('reference')
  const reference = o.reference as string
  if (o.memo !== `${MEMO_PREFIX}${reference}`) stop('memo')
  if (typeof o.reference_expires_ts !== 'number' || !Number.isSafeInteger(o.reference_expires_ts)) stop('expired')
  if ((o.reference_expires_ts as number) <= ctx.nowSec) stop('expired')
  if (!isAcceptableRecipient(o.recipient, ctx.wallet) || o.recipient === reference) stop('recipient')
  const recipient = o.recipient as string
  // T-PD-14 P1.3: only the payee pinned in the build.
  if (!(await isPinnedPayee(recipient, ctx.payeeSha256))) stop('payee')
  // The token account must be the recipient's canonical USDC account (the one the backend verifies against).
  const ata = await deriveAssociatedTokenAddress(recipient, PINNED_MINT)
  if (o.recipient_token_account !== ata) stop('recipient token account')
  return {
    amount,
    amountDisplay: display,
    decimals: PINNED_DECIMALS,
    memo: o.memo as string,
    mint: PINNED_MINT,
    priceText: priceText(amount, PINNED_DECIMALS),
    recipient,
    recipientTokenAccount: ata,
    reference,
    referenceExpiresTs: o.reference_expires_ts as number,
  }
}
