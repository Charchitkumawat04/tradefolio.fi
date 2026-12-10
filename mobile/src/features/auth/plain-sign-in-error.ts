import { ApiError } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import {
  MWA_AUTHORIZATION_FAILED,
  plainWalletError,
  WALLET_DECLINED,
} from '@/features/wallet/util/wallet-error-text'

import { SignInError } from './sign-in'

/**
 * Text for any failure on the sign-in path: API, wallet or the app's own checks. Never the raw error text.
 * On this path the wallet is asked to authorize tradefolio.fi right after the user tapped "Sign in", so an MWA
 * ERROR_AUTHORIZATION_FAILED (-1) means the user closed or declined that prompt. Measured on the founder's Samsung with
 * Phantom (2026-12-11): tapping close next to Approve on the authorize sheet ended `authorize` with this code.
 */
export function plainSignInError(error: unknown): string {
  if (error instanceof ApiError) return plainApiError(error)
  if (error instanceof SignInError) return error.message
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined
  if (code === MWA_AUTHORIZATION_FAILED) return WALLET_DECLINED
  return plainWalletError(error)
}

/** True when the user (not a fault) ended sign-in in the wallet, so the panel stays calm. */
export function isSignInDecline(error: unknown): boolean {
  return plainSignInError(error) === WALLET_DECLINED
}
