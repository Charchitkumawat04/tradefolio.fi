// Read-only Solana mainnet reads the swap needs from a source independent of Jupiter (T-A5-05: SW-01 lookup tables,
// SW-04 reconciliation, SW-05 blockhash validity). Plain JSON-RPC over fetch with a deadline that covers the body, a size
// cap and no redirects. Nothing here signs or sends a transaction. Pure; no React imports.

import { getBase64Encoder } from '@solana/kit'

import { parseLookupTable } from './alt'
import { verifyFail } from './errors'

// Pinned public mainnet endpoint, independent of the app's (user-editable) cluster URL and of Jupiter.
export const MAINNET_RPC_URL = 'https://api.mainnet-beta.solana.com'
const RPC_TIMEOUT_MS = 10_000
const MAX_RPC_BODY_BYTES = 512 * 1024

export interface SignatureStatus {
  err: unknown | null
  confirmationStatus: 'processed' | 'confirmed' | 'finalized' | null
}

export interface ChainReader {
  getLookupTables(addresses: string[]): Promise<ReadonlyMap<string, readonly string[]>>
  isBlockhashValid(blockhash: string): Promise<boolean>
  getSignatureStatus(signature: string): Promise<SignatureStatus | null>
}

export async function readBodyWithin(res: Response, maxBytes: number, deadline: Promise<never>): Promise<string> {
  const declared = Number(res.headers.get('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error('response too large')
  const text = await Promise.race([res.text(), deadline])
  if (text.length > maxBytes) throw new Error('response too large')
  return text
}

export function createChainReader(
  options: { url?: string; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): ChainReader {
  const url = options.url ?? MAINNET_RPC_URL
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const timeoutMs = options.timeoutMs ?? RPC_TIMEOUT_MS

  async function call(method: string, params: unknown[]): Promise<unknown> {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(new Error('rpc timeout'))
      }, timeoutMs)
    })
    try {
      const res = await Promise.race([
        doFetch(url, {
          body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
          headers: { 'content-type': 'application/json' },
          method: 'POST',
          redirect: 'error',
          signal: controller.signal,
        }),
        deadline,
      ])
      if (res.status !== 200) throw new Error(`rpc http ${res.status}`)
      const body = JSON.parse(await readBodyWithin(res, MAX_RPC_BODY_BYTES, deadline)) as {
        result?: unknown
        error?: unknown
      }
      if (body.error !== undefined || !('result' in body)) throw new Error('rpc error')
      return body.result
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    async getLookupTables(addresses) {
      const result = (await call('getMultipleAccounts', [
        addresses,
        { commitment: 'confirmed', encoding: 'base64' },
      ])) as {
        value?: ({ owner?: unknown; data?: unknown } | null)[]
      }
      const values = result?.value
      if (!Array.isArray(values) || values.length !== addresses.length) throw new Error('lookup tables: bad shape')
      const out = new Map<string, readonly string[]>()
      addresses.forEach((address, i) => {
        const v = values[i]
        if (!v) verifyFail('ALT', 'lookup table does not exist')
        const data = Array.isArray(v.data) && typeof v.data[0] === 'string' && v.data[1] === 'base64' ? v.data[0] : null
        if (typeof v.owner !== 'string' || data === null) verifyFail('ALT', 'lookup table account has a bad shape')
        out.set(address, parseLookupTable({ data: new Uint8Array(getBase64Encoder().encode(data)), owner: v.owner }))
      })
      return out
    },

    async getSignatureStatus(signature) {
      const result = (await call('getSignatureStatuses', [[signature], { searchTransactionHistory: true }])) as {
        value?: unknown[]
      }
      const v = Array.isArray(result?.value) ? result.value[0] : undefined
      if (v === undefined) throw new Error('signature status: bad shape')
      if (v === null) return null
      const rec = v as { err?: unknown; confirmationStatus?: unknown }
      const cs = rec.confirmationStatus
      return {
        confirmationStatus: cs === 'processed' || cs === 'confirmed' || cs === 'finalized' ? cs : null,
        err: rec.err ?? null,
      }
    },

    async isBlockhashValid(blockhash) {
      const result = (await call('isBlockhashValid', [blockhash, { commitment: 'processed' }])) as { value?: unknown }
      if (typeof result?.value !== 'boolean') throw new Error('blockhash: bad shape')
      return result.value
    },
  }
}
