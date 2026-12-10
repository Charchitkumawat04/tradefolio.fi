import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/features/data/api'

import { createCooldown, DEFAULT_429_WAIT_S } from './cooldown'

const A = 'A'.repeat(40)
const B = 'B'.repeat(40)

describe('A07: a wait the server asked for is enforced per wallet', () => {
  it('starts on a 429 with Retry-After and counts down to zero', () => {
    let t = 1_000_000
    const c = createCooldown(() => t)
    expect(c.note(A, new ApiError(429, 'RATE_LIMITED', 'x', 30))).toBe(30)
    t += 10_000
    expect(c.remainingSeconds(A)).toBe(20)
    t += 20_000
    expect(c.remainingSeconds(A)).toBe(0)
  })

  it('uses a default wait for a 429 without the header, and honours 503 only when it has one', () => {
    const c = createCooldown(() => 0)
    expect(c.note(A, new ApiError(429, 'RATE_LIMITED', 'x'))).toBe(DEFAULT_429_WAIT_S)
    expect(c.note(B, new ApiError(503, 'UNAVAILABLE', 'x'))).toBe(0)
    expect(c.note(B, new ApiError(503, 'UNAVAILABLE', 'x', 45))).toBe(45)
  })

  it('does not touch another wallet, and ignores other errors', () => {
    const c = createCooldown(() => 0)
    c.note(A, new ApiError(429, 'RATE_LIMITED', 'x', 30))
    expect(c.remainingSeconds(B)).toBe(0)
    expect(c.note(B, new ApiError(422, 'INSUFFICIENT_CASH', 'x'))).toBe(0)
    expect(c.note(B, new Error('boom'))).toBe(0)
  })

  it('never shortens a wait that is already running', () => {
    const c = createCooldown(() => 0)
    c.note(A, new ApiError(429, 'RATE_LIMITED', 'x', 120))
    expect(c.note(A, new ApiError(429, 'RATE_LIMITED', 'x', 5))).toBe(120)
  })

  it('tells listeners when a wait starts', () => {
    const c = createCooldown(() => 0)
    const l = vi.fn()
    c.subscribe(l)
    c.note(A, new ApiError(429, 'RATE_LIMITED', 'x', 5))
    expect(l).toHaveBeenCalledTimes(1)
  })
})
