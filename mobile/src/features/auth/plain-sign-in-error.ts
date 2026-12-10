import { ApiError } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { plainWalletError } from '@/features/wallet/util/wallet-error-text'

import { SignInError } from './sign-in'

/** Text for any failure on the sign-in path: API, wallet or the app's own checks. Never the raw error text. */
export function plainSignInError(error: unknown): string {
  if (error instanceof ApiError) return plainApiError(error)
  if (error instanceof SignInError) return error.message
  return plainWalletError(error)
}
