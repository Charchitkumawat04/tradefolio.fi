// What the Profile tab offers in each kind of build. Pure (no React Native), so a test can assert the release menu and
// route table. In the hackathon (release) build users must not be offered arbitrary message signing, test transactions or
// RPC settings: those template tools stay in the code for development (`__DEV__`) and every route to them redirects to
// Profile in release (see dev-only.tsx).

export type ProfileRouteName =
  'index' | 'methodology' | 'futures' | 'licences' | 'roadmap' | 'activity' | 'wallet-actions' | 'cluster'

export interface ProfileRoute {
  name: ProfileRouteName
  /**
   * content: static screens. wallet-read: reads the wallet's public history, writes nothing. wallet-tool: asks the
   * wallet to sign or send. settings: changes how the app talks to the network.
   */
  kind: 'content' | 'wallet-read' | 'wallet-tool' | 'settings'
  /** The route can ask a wallet to sign a message or a transaction. */
  signs: boolean
  /** Reachable in a release build. Everything else is development only. */
  releaseVisible: boolean
}

export const PROFILE_ROUTES: readonly ProfileRoute[] = [
  { kind: 'content', name: 'index', releaseVisible: true, signs: false },
  { kind: 'content', name: 'methodology', releaseVisible: true, signs: false },
  { kind: 'content', name: 'futures', releaseVisible: true, signs: false },
  { kind: 'content', name: 'licences', releaseVisible: true, signs: false },
  { kind: 'content', name: 'roadmap', releaseVisible: true, signs: false },
  // Read-only: lists recent signatures for the connected address and links to the explorer. Nothing is signed or sent.
  { kind: 'wallet-read', name: 'activity', releaseVisible: true, signs: false },
  // Template tools: sign a message, sign in with a free-form payload, sign / send a test transaction.
  { kind: 'wallet-tool', name: 'wallet-actions', releaseVisible: false, signs: true },
  // Not read-only: switches cluster and lets the user type any RPC URL, which the wallet and the swap checks then use.
  { kind: 'settings', name: 'cluster', releaseVisible: false, signs: false },
]

export function profileRoutes(dev: boolean): ProfileRoute[] {
  return PROFILE_ROUTES.filter((r) => dev || r.releaseVisible)
}

export type WalletRowId = 'wallet-actions' | 'activity' | 'cluster'

export interface WalletRow {
  id: WalletRowId
  label: string
  detail: string
  // Literal types, because typed routes only accept routes that exist.
  href: '/profile/wallet-actions' | '/profile/activity' | '/profile/cluster'
}

const ALL_WALLET_ROWS: readonly WalletRow[] = [
  {
    detail: 'Sign a message, sign in with Solana, test transactions',
    href: '/profile/wallet-actions',
    id: 'wallet-actions',
    label: 'Wallet actions',
  },
  { detail: 'Recent signatures for this address', href: '/profile/activity', id: 'activity', label: 'Activity' },
  { detail: 'RPC and wallet authorization target', href: '/profile/cluster', id: 'cluster', label: 'Network' },
]

/** The rows under the connected-wallet card, derived from the route table so the two cannot drift apart. */
export function walletRows(dev: boolean): WalletRow[] {
  const allowed = new Set<string>(profileRoutes(dev).map((r) => r.name))
  return ALL_WALLET_ROWS.filter((row) => allowed.has(row.id))
}
