// The connected wallet, named in plain words (T-DT-05 A-05). Wallets report an account label; some report an internal
// slug such as "phantom-wallet". A slug (lower case, joined by - or _) becomes words without the trailing "wallet";
// a label already written for people is kept as it is.
export const DISCONNECT_LABEL = 'Disconnect'

const FALLBACK = 'Connected wallet'

export function walletDisplayName(label: string | undefined): string {
  const raw = (label ?? '').trim()
  if (!raw) return FALLBACK
  const isSlug = /^[a-z0-9]+([-_][a-z0-9]+)*$/.test(raw)
  if (!isSlug) return raw
  const words = raw.split(/[-_]/).filter((w) => w !== 'wallet')
  if (!words.length) return FALLBACK
  return words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')
}
