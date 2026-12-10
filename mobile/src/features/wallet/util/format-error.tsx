import { plainWalletError, WALLET_GENERIC } from '@/features/wallet/util/wallet-error-text'

// Used by the template's wallet toasts and tool cards. Wallet declines and wrong-network failures get the app's plain
// sentence (device finding: the template showed "-3/sign request declined"); any other error keeps its own message.
export function formatError(error: unknown) {
  const plain = plainWalletError(error)
  if (plain !== WALLET_GENERIC) return plain
  if (error instanceof Error) {
    return error.message
  }
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message)
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error
  }
  return 'Unknown error occurred'
}
