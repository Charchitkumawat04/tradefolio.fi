// alt.ts, chain.ts, signature.ts and pending.ts. All RPC replies are recorded fixtures or explicit mocks; nothing here
// touches the network, a wallet or a transaction that could move funds.

import { generateKeyPairSigner, getAddressFromPublicKey, signBytes } from '@solana/kit'
import { describe, expect, it, vi } from 'vitest'

import { fixtures } from './__fixtures__'
import { ADDRESS_LOOKUP_TABLE_PROGRAM, parseLookupTable, resolveMessageAccounts } from './alt'
import { createChainReader, type ChainReader } from './chain'
import { SwapError } from './errors'
import {
  createKeyValuePendingStore,
  memoryPendingStore,
  parsePending,
  reconcilePending,
  type PendingSwap,
} from './pending'
import { signatureToBase58, verifyWalletSignature } from './signature'
import { RECORDED_TABLES } from './test-utils'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers }, status })

function reasonOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    return (e as SwapError).reason ?? (e as SwapError).code
  }
  return 'NO_ERROR'
}

const table = (opts: { owner?: string; type?: number; deactivation?: bigint; entries?: number } = {}) => {
  const data = new Uint8Array(56 + 32 * (opts.entries ?? 2))
  const view = new DataView(data.buffer)
  view.setUint32(0, opts.type ?? 1, true)
  view.setBigUint64(4, opts.deactivation ?? 0xffff_ffff_ffff_ffffn, true)
  data.fill(3, 56)
  return { data, owner: opts.owner ?? ADDRESS_LOOKUP_TABLE_PROGRAM }
}

describe('lookup tables (alt.ts)', () => {
  it('parses the recorded tables', () => {
    expect(RECORDED_TABLES.get('3oy9ojnsDzqmMNi87Gs7Hn5v3MPVqnWjG9k8BmzKR7yW')?.length).toBe(198)
    expect(RECORDED_TABLES.size).toBe(8) // 7 + 3 recorded, two tables shared by both recordings
  })

  it('rejects a wrong owner, a non-table, a deactivated table and a ragged size', () => {
    expect(reasonOf(() => parseLookupTable(table()))).toBe('NO_ERROR')
    expect(reasonOf(() => parseLookupTable(table({ owner: '11111111111111111111111111111111' })))).toBe('ALT')
    expect(reasonOf(() => parseLookupTable(table({ type: 0 })))).toBe('ALT')
    expect(reasonOf(() => parseLookupTable(table({ deactivation: 1234n })))).toBe('ALT')
    expect(reasonOf(() => parseLookupTable({ ...table(), data: new Uint8Array(57) }))).toBe('ALT')
  })

  it('resolves privileges in runtime order and rejects aliases and out-of-bounds indices', () => {
    const tables = new Map([['T', ['A', 'B', 'C']]])
    const header = { numReadonlyNonSignerAccounts: 1, numReadonlySignerAccounts: 0, numSignerAccounts: 1 }
    const r = resolveMessageAccounts({
      header,
      lookups: [{ lookupTableAddress: 'T', readonlyIndexes: [0], writableIndexes: [2] }],
      staticAccounts: ['W', 'X', 'P'],
      tables,
    })
    expect(r.map((a) => [a.address, a.signer, a.writable, a.fromLookup])).toEqual([
      ['W', true, true, false],
      ['X', false, true, false],
      ['P', false, false, false],
      ['C', false, true, true],
      ['A', false, false, true],
    ])
    const lookups = (w: number[]) => [{ lookupTableAddress: 'T', readonlyIndexes: [], writableIndexes: w }]
    expect(
      reasonOf(() => resolveMessageAccounts({ header, lookups: lookups([3]), staticAccounts: ['W'], tables })),
    ).toBe('ALT')
    expect(
      reasonOf(() => resolveMessageAccounts({ header, lookups: lookups([0]), staticAccounts: ['A'], tables })),
    ).toBe('ALT')
  })
})

describe('chain reader (mocked transport)', () => {
  it('reads lookup tables with getMultipleAccounts, refuses redirects, and parses the recorded reply', async () => {
    const rec = fixtures.rpcAlts as unknown as { request: { params: [string[]] }; response: unknown }
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => json(rec.response))
    const reader = createChainReader({ fetchImpl: fetchImpl as never })
    const out = await reader.getLookupTables(rec.request.params[0])
    expect(out.size).toBe(7)
    const init = fetchImpl.mock.calls[0]![1]!
    expect(init.redirect).toBe('error')
    expect(JSON.parse(String(init.body)).method).toBe('getMultipleAccounts')
  })

  it('fails a missing table as ALT and an oversized or slow reply as an error', async () => {
    const missing = createChainReader({ fetchImpl: (async () => json({ result: { value: [null] } })) as never })
    await expect(missing.getLookupTables(['T'])).rejects.toMatchObject({ reason: 'ALT' })
    const big = createChainReader({
      fetchImpl: (async () => json({ result: {} }, 200, { 'content-length': String(10 * 1024 * 1024) })) as never,
    })
    await expect(big.isBlockhashValid('x')).rejects.toThrow(/too large/)
    const stalled = createChainReader({
      fetchImpl: (async () =>
        ({
          headers: new Headers(),
          status: 200,
          text: () => new Promise<string>(() => undefined),
        }) as unknown as Response) as never,
      timeoutMs: 20,
    })
    await expect(stalled.isBlockhashValid('x')).rejects.toThrow(/timeout/)
  })

  it('parses signature statuses and blockhash validity', async () => {
    const reply = (result: unknown) => createChainReader({ fetchImpl: (async () => json({ result })) as never })
    expect(await reply({ value: [null] }).getSignatureStatus('s')).toBeNull()
    expect(await reply({ value: [{ confirmationStatus: 'finalized', err: null }] }).getSignatureStatus('s')).toEqual({
      confirmationStatus: 'finalized',
      err: null,
    })
    expect(await reply({ value: false }).isBlockhashValid('b')).toBe(false)
    await expect(reply({ value: 'yes' }).isBlockhashValid('b')).rejects.toThrow()
  })
})

describe('wallet signature (Ed25519, WebCrypto)', () => {
  it('verifies a real signature over the message and rejects others', async () => {
    const signer = await generateKeyPairSigner()
    const message = new TextEncoder().encode('message bytes')
    const sig = await signBytes(signer.keyPair.privateKey, message)
    const wallet = await getAddressFromPublicKey(signer.keyPair.publicKey)
    expect(await verifyWalletSignature(wallet, message, sig)).toBe(true)
    expect(await verifyWalletSignature(wallet, new TextEncoder().encode('other'), sig)).toBe(false)
    expect(await verifyWalletSignature(wallet, message, new Uint8Array(64).fill(7))).toBe(false)
    expect(await verifyWalletSignature('9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin', message, sig)).toBe(false)
    expect(signatureToBase58(sig)).toMatch(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/)
  })
})

const PENDING: PendingSwap = {
  createdAtMs: 1,
  executeHint: null,
  inAmount: '1000000',
  input: 'SOL',
  minOutAmount: '59541',
  output: 'USDC',
  recentBlockhash: '7aSMCJWitw6oQtTLFitXRSa5J5TED9dCAuC2stRjqRfh',
  signature: '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW',
  wallet: 'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS',
}

function chain(
  statuses: (ReturnType<ChainReader['getSignatureStatus']> extends Promise<infer T> ? T : never)[],
  valid: boolean | Error,
): ChainReader {
  const queue = [...statuses]
  return {
    getLookupTables: vi.fn(),
    getSignatureStatus: vi.fn(async () => (queue.length > 1 ? queue.shift()! : queue[0]!)),
    isBlockhashValid: vi.fn(async () => {
      if (valid instanceof Error) throw valid
      return valid
    }),
  }
}

describe('pending swaps (SW-04)', () => {
  it('persists and reads back only a well-formed record', () => {
    const store = memoryPendingStore()
    store.save(PENDING)
    expect(store.load()).toEqual(PENDING)
    expect(parsePending('{"signature":"x"}')).toBeNull()
    expect(parsePending('not json')).toBeNull()
    store.clear()
    expect(store.load()).toBeNull()
  })

  it('reports an unreadable record as corrupt instead of dropping it', () => {
    const map = new Map([['swap-pending-v1', '{broken']])
    const store = createKeyValuePendingStore({
      getString: (k) => map.get(k),
      remove: (k) => void map.delete(k),
      set: (k, v) => void map.set(k, v),
    })
    expect(store.load()).toBeNull()
    expect(store.isCorrupt()).toBe(true)
    expect(memoryPendingStore().isCorrupt()).toBe(false)
  })

  it.each([
    ['confirmed, no error → landed', [{ confirmationStatus: 'confirmed', err: null }], true, 'landed'],
    [
      'finalized with error → failed',
      [{ confirmationStatus: 'finalized', err: { InstructionError: [2, 1] } }],
      true,
      'failed',
    ],
    ['only processed → pending', [{ confirmationStatus: 'processed', err: null }], false, 'pending'],
    ['unknown, blockhash valid → pending', [null], true, 'pending'],
    ['unknown, blockhash expired, still unknown → not-landed', [null, null], false, 'not-landed'],
    [
      'unknown, then landed just before expiry → landed',
      [null, { confirmationStatus: 'confirmed', err: null }],
      false,
      'landed',
    ],
    ['RPC failure → pending', [null], new Error('down'), 'pending'],
  ] as const)('%s', async (_name, statuses, valid, expected) => {
    expect(await reconcilePending(PENDING, chain([...statuses] as never, valid as never))).toBe(expected)
  })
})
