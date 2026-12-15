// The Solana mainnet calls the two wallet actions need (T-PD-04): a recent blockhash, sending the signed transaction
// once, its status, whether its blockhash can still land, and balances. Plain JSON-RPC over fetch to the same pinned
// public endpoint the swap reads (swap/chain.ts), with a deadline that covers the body, a size cap and no redirects.
// The backend checks everything again on its own RPC; nothing here is trusted for an unlock. Pure; no React imports.

import { MAINNET_RPC_URL, readBodyWithin } from '@/features/swap/chain'

export interface SignatureStatus {
  err: unknown | null
  confirmationStatus: 'processed' | 'confirmed' | 'finalized' | null
}

export interface TokenAccountInfo {
  mint: string
  owner: string
  amount: bigint
}

export interface TxRpc {
  latestBlockhash(): Promise<{ blockhash: string; lastValidBlockHeight: bigint }>
  /** Sends once (no retries by the node beyond its default). Throws RpcRejected on a JSON-RPC error answer. */
  sendTransaction(base64Wire: string): Promise<string>
  signatureStatus(signature: string): Promise<SignatureStatus | null>
  isBlockhashValid(blockhash: string): Promise<boolean>
  lamports(address: string): Promise<bigint>
  /** A classic SPL token account, or null when the account does not exist. */
  tokenAccount(address: string): Promise<TokenAccountInfo | null>
  accountExists(address: string): Promise<boolean>
  /**
   * T-PD-15: simulates the unsigned transaction (sigVerify false), as Phantom advises before signing. `err` is null when
   * it would succeed, otherwise the kind of error. Throws when the node cannot answer.
   */
  simulate?(base64Wire: string): Promise<{ err: string | null; unitsConsumed: number | null }>
}

/**
 * The node answered with a JSON-RPC error to sendTransaction (for example a failed preflight). T-PD-10 F1: this does
 * NOT prove it was not sent (another node may have forwarded it); the flow keeps the record and lets finality decide.
 */
export class RpcRejected extends Error {
  constructor(public readonly detail: string) {
    super(`rpc refused the transaction: ${detail}`)
    this.name = 'RpcRejected'
  }
}

const TIMEOUT_MS = 12_000
const MAX_BODY = 256 * 1024
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,90}$/
const UINT = /^\d{1,30}$/
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'

export function createTxRpc(options: { url?: string; fetchImpl?: typeof fetch; timeoutMs?: number } = {}): TxRpc {
  const url = options.url ?? MAINNET_RPC_URL
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS

  async function call(method: string, params: unknown[]): Promise<{ result?: unknown; error?: unknown }> {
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
      return JSON.parse(await readBodyWithin(res, MAX_BODY, deadline)) as { result?: unknown; error?: unknown }
    } finally {
      clearTimeout(timer)
    }
  }

  async function result(method: string, params: unknown[]): Promise<unknown> {
    const body = await call(method, params)
    if (body.error !== undefined || !('result' in body)) throw new Error(`rpc error in ${method}`)
    return body.result
  }

  return {
    async accountExists(address) {
      const r = (await result('getAccountInfo', [address, { commitment: 'confirmed', encoding: 'base64' }])) as {
        value?: unknown
      }
      if (r?.value === undefined) throw new Error('account: bad shape')
      return r.value !== null
    },

    async simulate(base64Wire) {
      const r = (await result('simulateTransaction', [
        base64Wire,
        { commitment: 'confirmed', encoding: 'base64', replaceRecentBlockhash: false, sigVerify: false },
      ])) as { value?: { err?: unknown; unitsConsumed?: unknown } }
      if (!r?.value || !('err' in r.value)) throw new Error('simulate: bad shape')
      const e = r.value.err
      const err = e === null ? null : typeof e === 'string' ? e : typeof e === 'object' && e !== null ? (Object.keys(e)[0] ?? 'error') : 'error'
      const u = r.value.unitsConsumed
      return { err, unitsConsumed: typeof u === 'number' && Number.isSafeInteger(u) ? u : null }
    },

    async isBlockhashValid(blockhash) {
      // T-PD-10 F1: an expiry counts only as seen by a confirmed bank, never a processed one.
      const r = (await result('isBlockhashValid', [blockhash, { commitment: 'confirmed' }])) as { value?: unknown }
      if (typeof r?.value !== 'boolean') throw new Error('blockhash: bad shape')
      return r.value
    },

    async lamports(address) {
      const r = (await result('getBalance', [address, { commitment: 'confirmed' }])) as { value?: unknown }
      if (typeof r?.value !== 'number' || !Number.isSafeInteger(r.value) || r.value < 0)
        throw new Error('balance: bad shape')
      return BigInt(r.value)
    },

    async latestBlockhash() {
      const r = (await result('getLatestBlockhash', [{ commitment: 'confirmed' }])) as {
        value?: { blockhash?: unknown; lastValidBlockHeight?: unknown }
      }
      const v = r?.value
      if (
        typeof v?.blockhash !== 'string' ||
        !B58.test(v.blockhash) ||
        typeof v.lastValidBlockHeight !== 'number' ||
        !Number.isSafeInteger(v.lastValidBlockHeight)
      )
        throw new Error('blockhash: bad shape')
      return { blockhash: v.blockhash, lastValidBlockHeight: BigInt(v.lastValidBlockHeight) }
    },

    async sendTransaction(base64Wire) {
      const body = await call('sendTransaction', [
        base64Wire,
        { encoding: 'base64', maxRetries: 5, preflightCommitment: 'confirmed', skipPreflight: false },
      ])
      if (body.error !== undefined) {
        const e = body.error as { code?: unknown; message?: unknown }
        throw new RpcRejected(`${String(e?.code ?? '')} ${typeof e?.message === 'string' ? e.message.slice(0, 120) : ''}`.trim())
      }
      if (typeof body.result !== 'string' || !B58.test(body.result)) throw new Error('send: bad shape')
      return body.result
    },

    async signatureStatus(signature) {
      const r = (await result('getSignatureStatuses', [[signature], { searchTransactionHistory: true }])) as {
        value?: unknown[]
      }
      const v = Array.isArray(r?.value) ? r.value[0] : undefined
      if (v === undefined) throw new Error('signature status: bad shape')
      if (v === null) return null
      const rec = v as { err?: unknown; confirmationStatus?: unknown }
      const cs = rec.confirmationStatus
      return {
        confirmationStatus: cs === 'processed' || cs === 'confirmed' || cs === 'finalized' ? cs : null,
        err: rec.err ?? null,
      }
    },

    async tokenAccount(address) {
      const r = (await result('getAccountInfo', [address, { commitment: 'confirmed', encoding: 'jsonParsed' }])) as {
        value?: {
          owner?: unknown
          data?: { parsed?: { type?: unknown; info?: { mint?: unknown; owner?: unknown; tokenAmount?: { amount?: unknown } } } }
        } | null
      }
      if (r?.value === undefined) throw new Error('token account: bad shape')
      if (r.value === null) return null
      const info = r.value.data?.parsed?.info
      const amount = info?.tokenAmount?.amount
      if (
        r.value.owner !== TOKEN_PROGRAM ||
        r.value.data?.parsed?.type !== 'account' ||
        typeof info?.mint !== 'string' ||
        typeof info.owner !== 'string' ||
        typeof amount !== 'string' ||
        !UINT.test(amount)
      )
        throw new Error('token account: bad shape')
      return { amount: BigInt(amount), mint: info.mint, owner: info.owner }
    },
  }
}
