import { describe, expect, it } from 'vitest'

import { createTxRpc } from './solana-rpc'

function fakeFetch(result: unknown, seen: { method: string; params: unknown[] }[]): typeof fetch {
  return (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { method: string; params: unknown[] }
    seen.push(body)
    return new Response(JSON.stringify({ id: 1, jsonrpc: '2.0', result }), { status: 200 })
  }) as typeof fetch
}

describe('T-PD-10 F1: an expiry is read at confirmed, never at processed', () => {
  it('isBlockhashValid asks at commitment confirmed', async () => {
    const seen: { method: string; params: unknown[] }[] = []
    const rpc = createTxRpc({ fetchImpl: fakeFetch({ value: false }, seen) })
    expect(await rpc.isBlockhashValid('11111111111111111111111111111111')).toBe(false)
    expect(seen[0]!.method).toBe('isBlockhashValid')
    expect(seen[0]!.params[1]).toEqual({ commitment: 'confirmed' })
  })
})

describe('T-PD-15: the pre-sign simulation (Phantom: simulate with sigVerify false before signing)', () => {
  it('asks simulateTransaction with sigVerify false, and reads err and units', async () => {
    const seen: { method: string; params: unknown[] }[] = []
    const rpc = createTxRpc({ fetchImpl: fakeFetch({ value: { err: { InstructionError: [2, 'ProgramFailedToComplete'] }, unitsConsumed: 100000 } }, seen) })
    expect(await rpc.simulate!('AAAA')).toEqual({ err: 'InstructionError', unitsConsumed: 100000 })
    expect(seen[0]!.method).toBe('simulateTransaction')
    expect(seen[0]!.params[1]).toEqual({ commitment: 'confirmed', encoding: 'base64', replaceRecentBlockhash: false, sigVerify: false })
  })
  it('a clean simulation has err null', async () => {
    const rpc = createTxRpc({ fetchImpl: fakeFetch({ value: { err: null, unitsConsumed: 137167 } }, []) })
    expect(await rpc.simulate!('AAAA')).toEqual({ err: null, unitsConsumed: 137167 })
  })
})
