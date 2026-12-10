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
  SWAP_DISABLED: 'In-app swap is in security review. Coming soon.',
  VERIFY_FAILED:
    'This transaction did not pass the safety checks, so nothing was signed. Get a new quote and try again.',
  WALLET_AUTH: 'Your wallet session expired. Reconnect your wallet and try again.',
  WALLET_ERROR: 'Your wallet could not sign this swap. Nothing was sent.',
  WALLET_NOT_FOUND: 'No compatible wallet app was found on this phone.',
  WRONG_CLUSTER: 'Swaps run on Solana mainnet. Switch the app and your wallet to mainnet and try again.',
})

export class SwapError extends Error {
  readonly code: SwapErrorCode
  readonly detail: string | undefined
  // Extra context the UI may show next to the plain message (for example a landed signature to check).
  readonly signature: string | undefined

  constructor(code: SwapErrorCode, detail?: string, signature?: string) {
    super(SWAP_ERROR_MESSAGE[code])
    this.name = 'SwapError'
    this.code = code
    this.detail = detail === undefined ? undefined : detail.slice(0, 200)
    this.signature = signature
  }
}

export function isSwapError(error: unknown): error is SwapError {
  return error instanceof SwapError
}
