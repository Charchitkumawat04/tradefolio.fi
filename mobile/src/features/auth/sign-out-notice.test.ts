import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { signOutNotice } from './sign-out-notice'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

describe('sign-out outcome notices (T-A5-14 UX04)', () => {
  it('says nothing after a clean sign-out', () => {
    expect(signOutNotice({ clearFailed: false, localOnly: false })).toBeNull()
  })

  it('failed revoke: signed out here only, the server session ends by itself within 24 hours', () => {
    const n = signOutNotice({ clearFailed: false, localOnly: true })
    expect(n?.title).toBe('Signed out on this device only')
    expect(n?.tone).toBe('neutral')
    expect(n?.body).toContain('within 24 hours')
  })

  it('failed secure delete: warns that the saved copy is still on the device, server ended the session', () => {
    const n = signOutNotice({ clearFailed: true, localOnly: false })
    expect(n?.title).toBe('Could not clear the session on this device')
    expect(n?.tone).toBe('warning')
    expect(n?.body).toContain('the server ended the session')
    expect(n?.body).toContain('Restart the app and sign out again')
  })

  it('both failed: the warning, and it does not claim the server ended the session', () => {
    const n = signOutNotice({ clearFailed: true, localOnly: true })
    expect(n?.title).toBe('Could not clear the session on this device')
    expect(n?.tone).toBe('warning')
    expect(n?.body).toContain('could not confirm it ended the session')
    expect(n?.body).not.toContain('the server ended the session')
  })
})

describe('Profile shows the outcome without a connected wallet', () => {
  const profile = read('src/features/profile/profile-screen.tsx')

  it('renders the shared notices once, outside the wallet-connected branch', () => {
    expect(profile.match(/<SignOutNotices\s*\/>/g)).toHaveLength(1)
    const walletBranch = profile.slice(profile.indexOf('{wallet.account ? ('), profile.indexOf('Who is signed in'))
    expect(walletBranch).not.toContain('<SignOutNotices')
  })

  it('stops the sign-in panel repeating them under the connected wallet', () => {
    expect(profile).toMatch(/<SignInPanel[^>]*hideSignOutNotice/)
  })
})
