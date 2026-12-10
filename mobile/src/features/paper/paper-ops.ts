// Every paper operation (place, check, close, cancel, reset, portfolio read) belongs to the wallet and session that
// started it (review A02). It captures {wallet, token, generation} when it begins, hands THAT token to the API call
// (the API module has no "current session" lookup), and asks again immediately before sending. If the connected wallet
// or the session is no longer the captured one, nothing is sent. Pure: the session source is injected.

import { ApiError } from '@/features/data/api'

import type { Cooldown } from './cooldown'

export interface PaperSession {
  wallet: string
  token: string
  generation: number
}

/** The part of the session store these rules need. */
export interface SessionSource {
  generation(): number
  get(): { address: string; token: string } | null
  connectedWallet(): string | null
}

/** Throws UNAUTHORIZED when there is no session for the wallet that is connected now. */
export function captureSession(src: SessionSource): PaperSession {
  const s = src.get()
  const connected = src.connectedWallet()
  if (!s || (connected !== null && connected !== s.address)) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Sign in with your wallet first.')
  }
  return { generation: src.generation(), token: s.token, wallet: s.address }
}

/** True only while the very same session of the very same wallet is in force and that wallet is still connected. */
export function isCurrent(src: SessionSource, s: PaperSession): boolean {
  const now = src.get()
  const connected = src.connectedWallet()
  return (
    src.generation() === s.generation &&
    now !== null &&
    now.token === s.token &&
    now.address === s.wallet &&
    (connected === null || connected === s.wallet)
  )
}

const stale = () =>
  new ApiError(0, 'STALE_SESSION', 'The wallet or sign-in changed before this was sent, so nothing was sent.')

export function isStaleSession(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'STALE_SESSION'
}

/**
 * Runs one paper API call for the captured session. `call` receives the captured token and a guard to hand to the
 * request, which asks it again at the moment of sending. A wait the server asks for is recorded against the wallet that
 * made the call, never the wallet connected when the answer arrives. `checkCooldown` is for writes: they are refused,
 * unsent, while that wallet's wait runs.
 */
export async function paperCall<T>(
  env: { store: SessionSource; cooldown: Cooldown },
  s: PaperSession,
  call: (token: string, guard: () => boolean) => Promise<T>,
  opts: { checkCooldown?: boolean } = {},
): Promise<T> {
  const guard = () => isCurrent(env.store, s)
  if (!guard()) throw stale()
  if (opts.checkCooldown) {
    const seconds = env.cooldown.remainingSeconds(s.wallet)
    if (seconds > 0) throw new ApiError(429, 'COOLDOWN', 'Waiting as the server asked.', seconds)
  }
  try {
    return await call(s.token, guard)
  } catch (e) {
    if (!isStaleSession(e)) env.cooldown.note(s.wallet, e)
    throw e
  }
}
