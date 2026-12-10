// Plain wallet errors for everything outside the swap flow (sign-in, message signing, the wallet tools). Mobile Wallet
// Adapter protocol errors carry a numeric `code` (ERROR_NOT_SIGNED -3 = the user declined; ERROR_AUTHORIZATION_FAILED -1);
// client-side failures carry a string code. Duck-typed on purpose so this stays testable without the native module.
// The swap flow has its own, separate mapper (features/swap/wallet-errors.ts) that this module does not touch.

export const MWA_NOT_SIGNED = -3
export const MWA_AUTHORIZATION_FAILED = -1

export const WALLET_DECLINED = 'You declined in your wallet.'
export const WALLET_WRONG_NETWORK =
  'Your wallet is on a different network. Switch it to Solana mainnet (or devnet for testing) and try again.'
export const WALLET_NOT_FOUND = 'No compatible wallet app was found on this phone.'
export const WALLET_SESSION_ENDED = 'Your wallet session ended. Reconnect your wallet and try again.'
export const WALLET_GENERIC = 'Your wallet could not complete that. Nothing was signed.'

const DECLINE_TEXT = /declin|reject|denied|cancel|user (closed|dismissed)|sign request declined/i
const NETWORK_TEXT =
  /(wrong|different|mismatch\w*|unsupported|invalid|not\s+supported)\s+(cluster|network|chain)|(cluster|network|chain)\s+(mismatch|not\s+supported)|testnet mode|not in (testnet|devnet|mainnet)/i

export function plainWalletError(error: unknown): string {
  const rec = typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {}
  const code = rec.code
  const message = typeof rec.message === 'string' ? rec.message : typeof error === 'string' ? error : ''

  if (code === MWA_NOT_SIGNED || code === 'ERROR_ASSOCIATION_CANCELLED') return WALLET_DECLINED
  if (code === 'ERROR_WALLET_NOT_FOUND') return WALLET_NOT_FOUND
  if (NETWORK_TEXT.test(message)) return WALLET_WRONG_NETWORK
  if (code === MWA_AUTHORIZATION_FAILED) return WALLET_SESSION_ENDED
  if (DECLINE_TEXT.test(message)) return WALLET_DECLINED
  return WALLET_GENERIC
}

/** True when the user (not a fault) ended the request, so the UI can stay calm instead of showing an error state. */
export function isWalletDecline(error: unknown): boolean {
  return plainWalletError(error) === WALLET_DECLINED
}
