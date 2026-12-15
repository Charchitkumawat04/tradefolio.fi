import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { SIGN_IN_COPY } from './sign-in-copy'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

// T-DT-05 A-04, wording and icon only: the protocol, the session and the flow are unchanged.
describe('sign-in wording (A-04)', () => {
  it('the title and the button say "Sign in with wallet", with the wallet icon', () => {
    expect(SIGN_IN_COPY.title).toBe('Sign in with wallet')
    expect(SIGN_IN_COPY.button).toBe('Sign in with wallet')
    expect(SIGN_IN_COPY.icon).toBe('wallet')
  })

  it('names Solana in the secondary text', () => {
    expect(SIGN_IN_COPY.how).toMatch(/Solana/)
    expect(SIGN_IN_COPY.title).not.toMatch(/Solana/)
  })

  it('keeps the no-funds sentence word for word (T-PD-07 A1: "Signing in", not every signature)', () => {
    expect(SIGN_IN_COPY.noFunds).toBe(
      'Signing in moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase.',
    )
  })

  it('the panel uses the copy and no longer shows the pen icon or "Sign in with Solana" as a label', () => {
    const src = read('src/features/auth/sign-in-panel.tsx')
    expect(src).toMatch(/SIGN_IN_COPY\.title/)
    expect(src).toMatch(/SIGN_IN_COPY\.button/)
    expect(src).not.toMatch(/icon="pen-line"/)
    expect(src).not.toMatch(/label="Sign in with Solana"/)
    expect(src).not.toMatch(/>\s*Sign in with Solana\s*</)
  })
})
