import { describe, expect, it } from 'vitest'

import { SwapError } from './errors'
import { mapWalletError } from './wallet-errors'

// MWA protocol error shape: `new SolanaMobileWalletAdapterProtocolError(id, code, message)` has `.code` (number) and
// `.name` 'SolanaMobileWalletAdapterProtocolError'. Client errors carry a string code. These are duck-typed stand-ins.
const protocolError = (code: number, message: string) =>
  Object.assign(new Error(message), { code, name: 'SolanaMobileWalletAdapterProtocolError' })
const clientError = (code: string, message: string) =>
  Object.assign(new Error(message), { code, name: 'SolanaMobileWalletAdapterError' })

describe('wallet error mapping', () => {
  it('maps ERROR_NOT_SIGNED (-3) to "declined in wallet"', () => {
    const e = mapWalletError(protocolError(-3, 'User declined to authorize transactions'))
    expect(e.code).toBe('DECLINED')
    expect(e.message).toBe('You declined in your wallet. Nothing was signed or sent.')
  })
  it('maps the wallet being closed (ERROR_ASSOCIATION_CANCELLED) to declined', () => {
    expect(mapWalletError(clientError('ERROR_ASSOCIATION_CANCELLED', 'cancelled')).code).toBe('DECLINED')
  })
  it('falls back to message text for wallets that report a decline without a code', () => {
    expect(mapWalletError(new Error('User rejected the request')).code).toBe('DECLINED')
    expect(mapWalletError('request denied').code).toBe('DECLINED')
  })
  it('maps authorization failure to "reconnect", or to the wrong-cluster message when the text says so', () => {
    expect(mapWalletError(protocolError(-1, 'auth token expired')).code).toBe('WALLET_AUTH')
    expect(mapWalletError(protocolError(-1, 'Cluster mismatch: wallet is on devnet')).code).toBe('WRONG_CLUSTER')
    expect(mapWalletError(new Error('wrong network selected in wallet')).code).toBe('WRONG_CLUSTER')
  })
  it('maps a missing wallet app', () => {
    expect(mapWalletError(clientError('ERROR_WALLET_NOT_FOUND', 'no wallet')).code).toBe('WALLET_NOT_FOUND')
  })
  it('maps anything else to a generic wallet error that says nothing was sent', () => {
    const e = mapWalletError(protocolError(-100, 'attest origin failed'))
    expect(e.code).toBe('WALLET_ERROR')
    expect(e.message).toMatch(/Nothing was sent/)
    expect(mapWalletError(undefined).code).toBe('WALLET_ERROR')
    expect(mapWalletError(42).code).toBe('WALLET_ERROR')
  })
  it('passes our own errors through unchanged', () => {
    const own = new SwapError('VERIFY_FAILED', 'x')
    expect(mapWalletError(own)).toBe(own)
  })
})
