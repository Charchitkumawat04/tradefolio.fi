// T-PD-14 P1.3: the payee is pinned in the build. EXPO_PUBLIC_PAYEE_SHA256 holds the hex SHA-256 of tradefolio.fi's
// recipient address (base58, UTF-8); the address itself is never in source or in the env. A recipient from the server
// is paid only when its digest equals the pin; with no pin in the build, nothing is paid (fails closed). A0 sets the
// value at build time; scripts/check-release-env.js requires it when the paywall is on. Pure; WebCrypto only.

const HEX64 = /^[0-9a-f]{64}$/

/** The build's pin, or null when it is missing or malformed. Read literally, so Expo inlines it at build time. */
export function buildPayeePin(): string | null {
  const v = (process.env.EXPO_PUBLIC_PAYEE_SHA256 ?? '').trim().toLowerCase()
  return HEX64.test(v) ? v : null
}

/** Hex SHA-256 of the base58 address. */
export async function payeeDigest(address: string): Promise<string> {
  const bytes = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(address)))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** True only when `pin` (default: the build's) is set and equals the address's digest. */
export async function isPinnedPayee(address: string, pin: string | null | undefined): Promise<boolean> {
  const p = pin === undefined ? buildPayeePin() : pin === null ? null : pin.trim().toLowerCase()
  if (p === null || !HEX64.test(p)) return false
  return (await payeeDigest(address)) === p
}
