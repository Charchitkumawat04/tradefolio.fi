// Mobile Wallet Adapter app identity. Wallets show this on every connect and sign request (Phantom showed "mobile" for
// the template value). The icon is a path relative to the URI, as the MWA spec defines.
export const APP_IDENTITY = {
  icon: 'apple-touch-icon.png',
  name: 'tradefolio.fi',
  uri: 'https://tradefolio.fi',
} as const
