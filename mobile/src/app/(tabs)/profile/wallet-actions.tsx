import { DevOnly } from '@/features/profile/dev-only'
import { ToolsFeatureWalletActions } from '@/features/tools/tools-feature-wallet-actions'

// Template wallet tools (sign message, sign in, transactions). Development only: in a release build this route
// redirects to Profile, and nothing in the Profile menu links here.
export default function WalletActions() {
  return (
    <DevOnly>
      <ToolsFeatureWalletActions />
    </DevOnly>
  )
}
