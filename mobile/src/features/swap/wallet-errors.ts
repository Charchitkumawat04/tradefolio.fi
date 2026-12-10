// Maps what Mobile Wallet Adapter throws while signing to a plain SwapError. MWA protocol errors carry a numeric
// `code` (ERROR_AUTHORIZATION_FAILED -1, ERROR_NOT_SIGNED -3, ...); client-side failures carry a string code
// (ERROR_WALLET_NOT_FOUND, ERROR_ASSOCIATION_CANCELLED, ...). Duck-typed on purpose so this stays testable without the
// native module. Which code a given wallet app (for example Phantom) returns on "Reject" is confirmed on the device
// by A0's run; the message fallback below covers wallets that report a decline with text only.

import { isSwapError, SwapError } from './errors'

export const MWA_ERROR_AUTHORIZATION_FAILED = -1
export const MWA_ERROR_NOT_SIGNED = -3 // "user declined to sign one or more payloads"

const DECLINE_TEXT = /declin|reject|denied|cancel|user (closed|dismissed)/i
const CLUSTER_TEXT =
  /(wrong|different|mismatch\w*|unsupported|invalid)\s+(cluster|network|chain)|(cluster|network|chain)\s+mismatch/i

export function mapWalletError(error: unknown): SwapError {
  if (isSwapError(error)) return error
  const rec = typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {}
  const code = rec.code
  const message = typeof rec.message === 'string' ? rec.message : typeof error === 'string' ? error : ''
  const detail = `${typeof rec.name === 'string' ? rec.name : 'wallet'} ${String(code ?? '')} ${message}`.trim()

  if (code === MWA_ERROR_NOT_SIGNED || code === 'ERROR_ASSOCIATION_CANCELLED') return new SwapError('DECLINED', detail)
  if (code === 'ERROR_WALLET_NOT_FOUND') return new SwapError('WALLET_NOT_FOUND', detail)
  if (code === MWA_ERROR_AUTHORIZATION_FAILED) {
    return new SwapError(CLUSTER_TEXT.test(message) ? 'WRONG_CLUSTER' : 'WALLET_AUTH', detail)
  }
  if (CLUSTER_TEXT.test(message)) return new SwapError('WRONG_CLUSTER', detail)
  if (DECLINE_TEXT.test(message)) return new SwapError('DECLINED', detail)
  return new SwapError('WALLET_ERROR', detail)
}
