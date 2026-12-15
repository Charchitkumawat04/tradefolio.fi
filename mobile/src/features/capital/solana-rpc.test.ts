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
