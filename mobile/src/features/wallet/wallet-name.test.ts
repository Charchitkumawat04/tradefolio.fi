import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { DISCONNECT_LABEL, walletDisplayName } from './wallet-name'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

// T-DT-05 A-05: the wallet card showed the wallet's internal slug ("phantom-wallet") and an unlabelled 18 dp power icon.
describe('wallet name in plain words (A-05)', () => {
  it('turns a slug into the wallet name', () => {
    expect(walletDisplayName('phantom-wallet')).toBe('Phantom')
    expect(walletDisplayName('solflare')).toBe('Solflare')
    expect(walletDisplayName('seed-vault-wallet')).toBe('Seed Vault')
    expect(walletDisplayName('backpack_wallet')).toBe('Backpack')
  })

  it('keeps a name that is already written for people', () => {
    expect(walletDisplayName('Phantom')).toBe('Phantom')
    expect(walletDisplayName('Seed Vault Wallet')).toBe('Seed Vault Wallet')
  })

  it('falls back to a plain description when there is no usable label', () => {
    expect(walletDisplayName(undefined)).toBe('Connected wallet')
    expect(walletDisplayName('')).toBe('Connected wallet')
    expect(walletDisplayName('  ')).toBe('Connected wallet')
    expect(walletDisplayName('wallet')).toBe('Connected wallet')
  })

  it('the disconnect action is a labelled button', () => {
    expect(DISCONNECT_LABEL).toBe('Disconnect')
  })

  it('the account card is built from the app primitives, with a labelled button, not the template icon', () => {
    const src = read('src/features/wallet/wallet-feature-account.tsx')
    expect(src).not.toMatch(/heroui-native\/card|heroui-native\/chip|Ionicons/)
    expect(src).not.toMatch(/name="power"/)
    expect(src).toMatch(/walletDisplayName\(/)
    expect(src).toMatch(/label=\{DISCONNECT_LABEL\}/)
  })
})
