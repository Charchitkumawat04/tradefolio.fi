// Sign-in commit and sign-out as plain functions over the session store, so the ordering rules are unit-tested
// (reviews A02/A03). No React, no native imports.

import { ApiError } from '@/features/data/api'

import { SessionStorageError, type SessionStore, type StoredSession } from './session-core'
import { SignInError, signInWithSolana, type SignInDeps } from './sign-in'

/**
 * Runs the sign-in and saves the session only if nothing changed meanwhile: the connected wallet is still the address
 * that signed, and no other sign-in, sign-out or wallet switch happened since the start. A session the server issued
 * but the app refuses to keep is revoked, best effort.
 */
export async function signInAndCommit(
  store: SessionStore,
  deps: SignInDeps,
  revoke: (token: string) => Promise<void>,
): Promise<StoredSession> {
  const startedGeneration = store.generation()
  const session = await signInWithSolana(deps)
  let committed = false
  try {
    committed = await store.commitSignIn(session, startedGeneration)
  } catch (e) {
    // The secure write failed: the sign-in does not count. The server session it created is revoked, best effort.
    void revoke(session.token).catch(() => undefined)
    if (e instanceof SessionStorageError) {
      throw new SignInError(
        'STORAGE',
        'Could not save the sign-in on this device, so you are not signed in. Try again.',
      )
    }
    throw e
  }
  if (!committed) {
    void revoke(session.token).catch(() => undefined)
    throw new SignInError(
      'SUPERSEDED',
      'Your wallet or sign-in state changed while signing in, so nothing was saved. Sign in again.',
    )
  }
  return session
}

export interface SignOutResult {
  /** Whether the server confirmed the revoke. The app is signed out either way. */
  revoked: boolean
  /** Whether the saved session was deleted from this device's secure storage. False: say so, do not report success. */
  cleared: boolean
}

/**
 * Turns the current session off on this device first, then asks the server to revoke exactly that token. If sign-in
 * happened again while the revoke was pending, the new session is untouched. A 401 means the server had already ended
 * it, which counts as revoked.
 */
export async function signOutSession(
  store: SessionStore,
  revoke: (token: string) => Promise<void>,
): Promise<SignOutResult> {
  const captured = store.get()
  if (!captured) return { cleared: true, revoked: true }
  let cleared = true
  try {
    await store.clearIfToken(captured.token)
  } catch {
    // The token is already forgotten in memory, but the secure store could not delete it. Not reported as success.
    cleared = false
  }
  try {
    await revoke(captured.token)
    return { cleared, revoked: true }
  } catch (e) {
    return { cleared, revoked: e instanceof ApiError && e.status === 401 }
  }
}
