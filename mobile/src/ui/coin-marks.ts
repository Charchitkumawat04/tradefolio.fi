import { COINS } from '@/ui/icons.generated'

// The coin mark for an asset (T-DT-05 A-12): only the vendored cryptocurrency-icons 0.18.1 files (CC0-1.0, in
// src/assets/icons/coins, credited on the Licences screen). No coin shape is drawn by hand. Null when there is no mark.
export function coinMarkXml(asset: string): string | null {
  return Object.prototype.hasOwnProperty.call(COINS, asset) ? COINS[asset as keyof typeof COINS] : null
}
