import type { IconName } from '@/ui/primitives'

// Words for the sign-in panel (T-DT-05 A-04, wording and icon only). The flow is still Sign in with Solana against the
// backend (sign-in.ts); the label names what the user does, and Solana is named in the secondary text.
export const SIGN_IN_COPY: { title: string; button: string; icon: IconName; how: string; noFunds: string } = {
  button: 'Sign in with wallet',
  how: 'Your Solana wallet signs a one-time message to prove the address is yours.',
  icon: 'wallet',
  noFunds: 'Signing in moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase.',
  title: 'Sign in with wallet',
}
