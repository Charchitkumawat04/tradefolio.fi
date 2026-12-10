// Swap errors with plain, user-facing messages (ADR 0004 §3.5). Jupiter's and the wallet's own error text is kept in
// `detail` for diagnostics only; it is never shown as an instruction and never trusted for control flow, except the
// documented numeric codes.

export type SwapErrorCode =
  | 'INVALID_AMOUNT'
  | 'MINT_NOT_ALLOWED'
  | 'NOT_CONNECTED'
  | 'WRONG_CLUSTER'
  | 'NETWORK'
  | 'BAD_RESPONSE'
  | 'QUOTE_FAILED'
  | 'INSUFFICIENT_FUNDS'
  | 'INSUFFICIENT_SOL_FEES'
  | 'SLIPPAGE_INVALID'
  | 'PRICE_IMPACT_BLOCKED'
  | 'QUOTE_EXPIRED'
  | 'VERIFY_FAILED'
  | 'DECLINED'
  | 'WALLET_NOT_FOUND'
  | 'WALLET_AUTH'
  | 'WALLET_ERROR'
  | 'SLIPPAGE_EXCEEDED'
  | 'EXECUTE_UNKNOWN'
  | 'EXECUTE_FAILED'
  | 'SWAP_DISABLED'
  | 'PENDING'
  | 'SIGNED_DISCARDED'
  | 'PRICE_BOUND_UNAVAILABLE'
  | 'PRICE_BOUND_FAILED'
  | 'BALANCE_UNAVAILABLE'

export const SWAP_ERROR_MESSAGE: Readonly<Record<SwapErrorCode, string>> = Object.freeze({
  BAD_RESPONSE: 'Jupiter sent a reply this app does not understand, so nothing was signed. Try again in a moment.',
  DECLINED: 'You declined in your wallet. Nothing was signed or sent.',
  EXECUTE_FAILED: 'The swap did not complete. Your swap amount did not move; a network fee may apply.',
  EXECUTE_UNKNOWN:
    'The connection dropped after you approved, so the result is unknown. Check your wallet activity before trying again.',
  INSUFFICIENT_FUNDS: 'Your wallet does not hold enough of the token you are paying with.',
  INSUFFICIENT_SOL_FEES: 'You need more SOL in your wallet to cover network fees. Try a smaller amount.',
  INVALID_AMOUNT: 'Enter an amount greater than zero.',
  MINT_NOT_ALLOWED: 'This app only swaps SOL and USDC.',
  NETWORK: 'Network error. Check your connection and try again. Nothing was signed.',
  NOT_CONNECTED: 'Connect your wallet to swap.',
  PRICE_IMPACT_BLOCKED: 'This trade would move the price by more than 5%. Try a smaller amount.',
  QUOTE_EXPIRED: 'This quote expired. Get a new quote to continue.',
  QUOTE_FAILED: 'Jupiter could not give a quote for this swap. Try a different amount.',
  SLIPPAGE_EXCEEDED:
    'The price moved more than your slippage allows, so Jupiter did not complete the swap. Your swap amount did not move; a network fee may apply.',
  SLIPPAGE_INVALID: 'Manual slippage can be at most 1%.',
  PENDING:
    'A swap you approved may still land. Its status is being checked on Solana; a new swap is possible once it is settled.',
  BALANCE_UNAVAILABLE: 'Your balance could not be read yet, so nothing was quoted. Try again in a moment.',
  PRICE_BOUND_FAILED:
    'This quote is more than 3% worse than tradefolio.fi’s own market price, so the swap is disabled. Try a smaller amount or later.',
  PRICE_BOUND_UNAVAILABLE:
    'The app could not check this price against its own market quote, so the swap is disabled. Try again in a moment.',
  SIGNED_DISCARDED:
    'Your wallet returned a signature, but the quote, wallet or network changed while it was open, so nothing was sent. Get a new quote.',
  SWAP_DISABLED: 'In-app swap is in security review. Coming soon.',
  VERIFY_FAILED:
    'This transaction did not pass the safety checks, so nothing was signed. Get a new quote and try again.',
  WALLET_AUTH: 'Your wallet session expired. Reconnect your wallet and try again.',
  WALLET_ERROR: 'Your wallet could not sign this swap. Nothing was sent.',
  WALLET_NOT_FOUND: 'No compatible wallet app was found on this phone.',
  WRONG_CLUSTER: 'Swaps run on Solana mainnet. Switch the app and your wallet to mainnet and try again.',
})

// Non-sensitive reason codes for VERIFY_FAILED (T-A5-05 addendum): shown with the message so a failure on a device
// (release builds have no JS logs) says which check failed, without addresses, amounts or transaction bytes.
export type VerifyReason =
  | 'ROUTER' // order from a router this app cannot verify
  | 'DECODE' // transaction or message does not decode, wrong version or size
  | 'SIGNERS' // fee payer / signer slots are not exactly the wallet, or arrives pre-signed
  | 'ALT' // lookup table missing, inactive, malformed, out of bounds, or aliased account
  | 'ALT_FETCH' // lookup tables could not be read from mainnet
  | 'ATA_DERIVE' // the wallet's token-account addresses could not be derived (crypto unavailable or wrong)
  | 'PROGRAM' // a top-level program outside the allow-list
  | 'SYSTEM' // System instruction other than the wrap transfer
  | 'TOKEN' // SPL Token instruction other than SyncNative / CloseAccount of the wallet's wrapped SOL
  | 'ATA' // associated-token instruction not for the wallet's own allow-listed account
  | 'COMPUTE' // compute budget missing, duplicated, unbounded or above the fee cap
  | 'ROUTE_LAYOUT' // Jupiter instruction or route plan does not decode against the pinned IDL
  | 'ROUTE_ACCOUNTS' // a named Jupiter account is not in its exact role or privilege
  | 'ADAPTER' // a route step uses an adapter or account schema that is not audited
  | 'WALLET_EXPOSURE' // the wallet or one of its token accounts appears in an unbounded position
  | 'AMOUNT' // amount differs from the request or the order
  | 'SLIPPAGE' // slippage above the selection or the 1% release cap
  | 'FEE' // platform fee above the cap or to an unverified recipient
  | 'POSITIVE_SLIPPAGE' // nonzero positive-slippage share (not supported)
  | 'WRAP' // wrapped-SOL amount, sync or close does not match
  | 'INTENT' // order does not match the wallet, cluster or pair the user asked for
  | 'SIGNED_MISMATCH' // wallet returned a different message or signature slots
  | 'SIG_INVALID' // the returned signature does not verify for the wallet (Ed25519)

export class SwapError extends Error {
  readonly code: SwapErrorCode
  readonly detail: string | undefined
  // Extra context the UI may show next to the plain message (for example a landed signature to check).
  readonly signature: string | undefined
  readonly reason: VerifyReason | undefined

  constructor(code: SwapErrorCode, detail?: string, signature?: string, reason?: VerifyReason) {
    super(reason ? `${SWAP_ERROR_MESSAGE[code]} Code: ${reason}.` : SWAP_ERROR_MESSAGE[code])
    this.name = 'SwapError'
    this.code = code
    this.detail = detail === undefined ? undefined : detail.slice(0, 200)
    this.signature = signature
    this.reason = reason
  }
}

export function isSwapError(error: unknown): error is SwapError {
  return error instanceof SwapError
}

export function verifyFail(reason: VerifyReason, detail: string): never {
  throw new SwapError('VERIFY_FAILED', detail, undefined, reason)
}
