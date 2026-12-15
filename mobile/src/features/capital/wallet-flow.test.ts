import {
  type Address,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getCompiledTransactionMessageEncoder,
  getTransactionDecoder,
  type Transaction,
} from '@solana/kit'
import { beforeEach, describe, expect, it } from 'vitest'

import { ApiError } from '@/features/data/api'

import { currentJourneyOf } from './capital-api'
import { LIGHTHOUSE_PROGRAM } from './compute-budget'
import { buildCommitmentTransaction } from './memo-tx'
import { createKvPendingTxStore, memoryKv, type PendingTx } from './pending-tx'
import type { SignatureStatus, TxRpc } from './solana-rpc'
import { RpcRejected } from './solana-rpc'
import { labelAddress, labelBlockhash, testWallet, type TestWallet } from './test-keys'
import { decodeMessage } from './tx-shape'
import { assertShownIsUsable, createWalletTxFlow, ShowAgain, type WalletTxFlowDeps } from './wallet-flow'

const MEMO = 'tradefolio.fi paper capital commitment\nhello'
const LIFETIME = { blockhash: labelBlockhash('flow'), lastValidBlockHeight: 1000n }

interface FakeChain {
  sent: string[]
  statuses: (SignatureStatus | null)[]
  blockhashValid: boolean[]
  sendError: unknown
}

function fakeRpc(chain: FakeChain): TxRpc {
  return {
    accountExists: async () => true,
    isBlockhashValid: async () => chain.blockhashValid.shift() ?? false,
    lamports: async () => 1_000_000n,
    latestBlockhash: async () => LIFETIME,
    sendTransaction: async (wire) => {
      if (chain.sendError) throw chain.sendError
      chain.sent.push(wire)
      const tx = getTransactionDecoder().decode(getBase64Encoder().encode(wire))
      const sig = Object.values(tx.signatures)[0] as Uint8Array
      const { getBase58Decoder } = await import('@solana/kit')
      return getBase58Decoder().decode(sig)
    },
    signatureStatus: async () => (chain.statuses.length > 1 ? chain.statuses.shift()! : (chain.statuses[0] ?? null)),
    tokenAccount: async () => null,
  }
}

const FINAL: SignatureStatus = { confirmationStatus: 'finalized', err: null }

let wallet: TestWallet
let chain: FakeChain
let store: ReturnType<typeof createKvPendingTxStore>
let posted: PendingTx[]
let postResult: () => Promise<string>
let connected: string | null

function deps(over: Partial<WalletTxFlowDeps<{ amount: number }, string>> = {}): WalletTxFlowDeps<{ amount: number }, string> {
  return {
    alreadyDone: async () => null,
    finalityBudgetMs: 10_000,
    kind: 'capital',
    now: (() => {
      let t = 0
      return () => (t += 1000)
    })(),
    post: async (p) => {
      posted.push(p)
      return postResult()
    },
    prepare: async () => ({
      built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
      detail: { capital: { amountMicroUsd: 1, endsJourney: null, journey: 1, nonce: 'n'.repeat(32) } },
    }),
    rpc: fakeRpc(chain),
    sign: (tx) => wallet.sign(tx),
    sleep: async () => undefined,
    store,
    wallet: () => connected,
    ...over,
  }
}

beforeEach(async () => {
  wallet = await testWallet()
  connected = wallet.address
  chain = { blockhashValid: [true], sendError: null, sent: [], statuses: [null, FINAL] }
  store = createKvPendingTxStore(memoryKv())
  posted = []
  postResult = async () => 'recorded'
})

describe('the wallet transaction flow (shared by the commitment and the payment)', () => {
  it('signs, checks, saves the signature before sending, waits for finality, posts once and clears the record', async () => {
    const order: string[] = []
    const s = createKvPendingTxStore(memoryKv())
    const spy = { ...s, save: (p: PendingTx) => (order.push(`save:${p.stage}`), s.save(p)) }
    const flow = createWalletTxFlow(
      deps({
        rpc: { ...fakeRpc(chain), sendTransaction: async (w) => (order.push('send'), fakeRpc(chain).sendTransaction(w)) },
        store: spy,
      }),
    )
    await flow.start({ amount: 1 })
    expect(order).toEqual(['save:sent', 'send', 'save:final']) // T-PD-14 P1.1: finality saved before the verify
    expect(flow.getState().status).toBe('done')
    expect(flow.getState().result).toBe('recorded')
    expect(posted).toHaveLength(1)
    expect(posted[0]!.signature).toBe(flow.getState().signature)
    expect(s.load('capital', wallet.address)).toBeNull()
    expect(chain.sent).toHaveLength(1)
  })

  it('a cancel or rejection in the wallet sends nothing and saves nothing', async () => {
    const flow = createWalletTxFlow(deps({ sign: async () => Promise.reject({ code: -3, message: 'declined' }) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('declined')
    expect(chain.sent).toHaveLength(0)
    expect(store.load('capital', wallet.address)).toBeNull()
  })

  it('a wallet that does not answer leaves nothing sent', async () => {
    const flow = createWalletTxFlow(deps({ sign: async () => Promise.reject({ code: 'ERROR_WALLET_NOT_FOUND' }) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('no-answer')
    expect(chain.sent).toHaveLength(0)
  })

  it('discards, unsent, a transaction the wallet changed or signed badly', async () => {
    const other = await testWallet()
    const variants: ((tx: Transaction) => Promise<Transaction>)[] = [
      // a different message
      async (tx) => {
        const signed = await wallet.sign(tx)
        const bytes = new Uint8Array(signed.messageBytes)
        bytes[bytes.length - 1] ^= 1
        return { ...signed, messageBytes: bytes } as unknown as Transaction
      },
      // signed by another key
      async (tx) => {
        const sig = await other.signBytes(new Uint8Array(tx.messageBytes))
        return { ...tx, signatures: { [wallet.address]: sig } } as unknown as Transaction
      },
      // an extra signature slot
      async (tx) => {
        const signed = await wallet.sign(tx)
        return { ...signed, signatures: { ...signed.signatures, [other.address]: new Uint8Array(64) } } as Transaction
      },
      // no signature
      async (tx) => tx,
    ]
    for (const sign of variants) {
      const flow = createWalletTxFlow(deps({ sign }))
      await flow.start({ amount: 1 })
      expect(flow.getState().status).toBe('not-sent')
      expect(flow.getState().notSent).toBe('discarded')
    }
    expect(chain.sent).toHaveLength(0)
    expect(store.load('capital', wallet.address)).toBeNull()
  })

  /** A wallet that adds one instruction for `program` at the end (accounts: `extra`, read-only) and signs what it changed. */
  function addingWallet(program: string, extra: string[] = [], data = new Uint8Array([7])) {
    return async (tx: Transaction): Promise<Transaction> => {
      type M = { staticAccounts: string[]; header: Record<string, number>; instructions: unknown[] }
      const m = structuredClone(getCompiledTransactionMessageDecoder().decode(tx.messageBytes)) as unknown as M
      const at = (a: string) => (m.staticAccounts.includes(a) ? m.staticAccounts.indexOf(a) : (m.staticAccounts.push(a), m.header.numReadonlyNonSignerAccounts!++, m.staticAccounts.length - 1))
      const programAddressIndex = at(program)
      m.instructions.push({ accountIndices: extra.map(at), data, programAddressIndex })
      const messageBytes = new Uint8Array(getCompiledTransactionMessageEncoder().encode(m as never))
      return wallet.sign({ messageBytes, signatures: { [wallet.address]: null } } as unknown as Transaction)
    }
  }

  it('T-PD-12: a wallet that adds a Lighthouse assertion: checked, saved, sent once, as the wallet signed it', async () => {
    const flow = createWalletTxFlow(deps({ sign: addingWallet(LIGHTHOUSE_PROGRAM, [labelAddress('a token account')]) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('done')
    expect(chain.sent).toHaveLength(1)
    const sent = getTransactionDecoder().decode(getBase64Encoder().encode(chain.sent[0]!))
    expect(decodeMessage(new Uint8Array(sent.messageBytes)).instructions.map((ix) => ix.program).at(-1)).toBe(LIGHTHOUSE_PROGRAM)
  })

  it('T-PD-12: a wallet that adds a System instruction: not sent, nothing saved, and the screen is told which program', async () => {
    const flow = createWalletTxFlow(deps({ sign: addingWallet('11111111111111111111111111111111') }))
    await flow.start({ amount: 1 })
    expect(flow.getState()).toMatchObject({ notSent: 'discarded', status: 'not-sent' })
    expect(flow.getState().walletChange).toMatch(/the System Program/)
    expect(chain.sent).toHaveLength(0)
    expect(store.load('capital', wallet.address)).toBeNull()
  })

  it('T-PD-12: the signature must verify over the bytes the wallet returned', async () => {
    const flow = createWalletTxFlow(
      deps({
        sign: async (tx) => {
          const changed = await addingWallet(LIGHTHOUSE_PROGRAM)(tx)
          // signed over our original bytes, but returning the changed ones
          const sig = await wallet.signBytes(new Uint8Array(tx.messageBytes))
          return { ...changed, signatures: { [wallet.address]: sig } } as unknown as Transaction
        },
      }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState().notSent).toBe('discarded')
    expect(chain.sent).toHaveLength(0)
  })

  it('sends nothing when the connected wallet changed while the wallet app was open', async () => {
    const flow = createWalletTxFlow(
      deps({
        sign: async (tx) => {
          connected = labelAddress('switched')
          return wallet.sign(tx)
        },
      }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('not-sent')
    expect(chain.sent).toHaveLength(0)
  })

  it('a refusal from the RPC to send keeps the record until finality decides (T-PD-10 F1; was: cleared at once)', async () => {
    chain.sendError = new RpcRejected('preflight')
    chain.statuses = [null]
    chain.blockhashValid = [true, false]
    const flow = createWalletTxFlow(deps())
    await flow.start({ amount: 1 })
    // T-PD-17 (b), changed: an expiry plus a lookup miss no longer clears the record; it stays unresolved.
    expect(flow.getState().status).toBe('unconfirmed')
    expect(flow.getState().notSent).toBeNull()
    expect(store.load('capital', wallet.address)).not.toBeNull()
  })

  it('a network failure while sending keeps the record and waits; an expired blockhash with no status means not landed', async () => {
    chain.sendError = new Error('network')
    chain.statuses = [null]
    chain.blockhashValid = [false]
    const flow = createWalletTxFlow(deps())
    await flow.start({ amount: 1 })
    // T-PD-17 (b), changed: "not landed" is not proven by an expired blockhash and no status; the record stays.
    expect(flow.getState().status).toBe('unconfirmed')
    expect(posted).toHaveLength(0)
    expect(store.load('capital', wallet.address)).not.toBeNull()
  })

  it('a transaction that failed on chain is reported, not posted', async () => {
    chain.statuses = [{ confirmationStatus: 'finalized', err: { InstructionError: [0, 'x'] } }]
    const flow = createWalletTxFlow(deps())
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('failed-on-chain')
    expect(posted).toHaveLength(0)
  })

  it('not final within the wait: unconfirmed, record kept; "Check again" only re-reads and posts the same signature', async () => {
    chain.statuses = [{ confirmationStatus: 'confirmed', err: null }]
    chain.blockhashValid = [true, true, true, true, true, true, true, true, true, true, true, true]
    const flow = createWalletTxFlow(deps({ finalityBudgetMs: 3000 }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')
    const saved = store.load('capital', wallet.address) as PendingTx
    expect(saved.signature).toBe(flow.getState().signature)
    chain.statuses = [FINAL]
    await flow.checkAgain()
    expect(flow.getState().status).toBe('done')
    expect(chain.sent).toHaveLength(1) // never re-sent
    expect(posted.map((p) => p.signature)).toEqual([saved.signature])
  })

  it('T-PD-05 rule (b): 409 CONFLICT and 503 RPC_UNAVAILABLE / RPC_DISAGREEMENT retry the same body, never a new note', async () => {
    const { capitalIsPermanent } = await import('./capital-api')
    const answers = [
      new ApiError(409, 'CONFLICT', 'x'),
      new ApiError(503, 'RPC_UNAVAILABLE', 'x'),
      new ApiError(503, 'RPC_DISAGREEMENT', 'x'),
    ]
    postResult = () => (answers.length ? Promise.reject(answers.shift()) : Promise.resolve('recorded'))
    const flow = createWalletTxFlow(deps({ isPermanent: capitalIsPermanent }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')
    await flow.checkAgain()
    expect(flow.getState().status).toBe('unconfirmed')
    await flow.checkAgain()
    expect(flow.getState().status).toBe('unconfirmed')
    await flow.checkAgain()
    expect(flow.getState().status).toBe('done')
    expect(chain.sent).toHaveLength(1)
    expect(posted).toHaveLength(4)
    const bodies = posted.map((p) => ({ nonce: p.capital!.nonce, txSignature: p.signature }))
    for (const b of bodies) expect(b).toEqual(bodies[0])
  })

  it('a backend that cannot be reached keeps the record; a permanent refusal is kept as refused', async () => {
    postResult = () => Promise.reject(new ApiError(0, 'NETWORK', 'x'))
    const flow = createWalletTxFlow(deps({ isPermanent: (e) => e instanceof ApiError && e.code === 'MEMO_MISMATCH' }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')
    postResult = () => Promise.reject(new ApiError(422, 'MEMO_MISMATCH', 'x'))
    await flow.checkAgain()
    expect(flow.getState().status).toBe('refused')
    expect(flow.getState().refusedCode).toBe('MEMO_MISMATCH')
    expect((store.load('capital', wallet.address) as PendingTx).stage).toBe('refused')
  })

  it('an answer lost after the backend recorded it is recognised, not paid or written twice', async () => {
    postResult = () => Promise.reject(new ApiError(409, 'CAPITAL_NONCE_USED', 'x'))
    const flow = createWalletTxFlow(deps({ alreadyDone: async (p) => `already ${p.signature.length > 0}` }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('done')
    expect(flow.getState().result).toBe('already true')
  })

  it('after a restart, a saved record is shown and nothing new can start until it is settled', async () => {
    postResult = () => Promise.reject(new ApiError(503, 'RPC_UNAVAILABLE', 'x'))
    await createWalletTxFlow(deps()).start({ amount: 1 })
    const again = createWalletTxFlow(deps())
    again.resume()
    expect(again.getState().status).toBe('unconfirmed')
    await again.start({ amount: 1 })
    expect(chain.sent).toHaveLength(1)
    expect(again.getState().status).toBe('unconfirmed')
  })

  it('an unreadable saved record means "check your wallet first", and only an explicit choice clears it', async () => {
    const kv = memoryKv()
    kv.set(`wallet-tx-v1:capital:${wallet.address}`, '{not json')
    const flow = createWalletTxFlow(deps({ store: createKvPendingTxStore(kv) }))
    flow.resume()
    expect(flow.getState().status).toBe('unknown')
    await flow.start({ amount: 1 })
    expect(chain.sent).toHaveLength(0)
    flow.forget()
    expect(flow.getState().status).toBe('idle')
    // T-PD-17 (b): leaving the screen never deletes it: the next start still finds it and signs nothing.
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unknown')
    expect(chain.sent).toHaveLength(0)
  })

  it('a second tap while one is in flight does nothing', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    const flow = createWalletTxFlow(deps({ sign: async (tx) => (await gate, wallet.sign(tx)) }))
    const first = flow.start({ amount: 1 })
    const second = flow.start({ amount: 1 })
    release()
    await Promise.all([first, second])
    expect(chain.sent).toHaveLength(1)
  })

  it('a preparation error leaves the flow idle with the error, and nothing is signed', async () => {
    let signed = false
    const flow = createWalletTxFlow(
      deps({
        prepare: async () => Promise.reject(new ApiError(0, 'NETWORK', 'x')),
        sign: async (tx) => ((signed = true), tx),
      }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('idle')
    expect(flow.getState().prepareError).toBeInstanceOf(ApiError)
    expect(signed).toBe(false)
  })

  it('T-PD-10 F1: a JSON-RPC error to send means it may have been sent: the record is kept', async () => {
    chain.sendError = new RpcRejected('-32002 Transaction simulation failed')
    postResult = () => Promise.reject(new ApiError(0, 'NETWORK', 'x'))
    const flow = createWalletTxFlow(deps())
    await flow.start({ amount: 1 })
    expect(flow.getState().status).not.toBe('not-sent')
    expect(store.load('capital', wallet.address)).not.toBeNull()
  })

  it('T-PD-10 F1: an error status counts only at confirmed or finalized, also when re-read after the blockhash expired', async () => {
    const processedErr: SignatureStatus = { confirmationStatus: 'processed', err: { InstructionError: [0, 'x'] } }
    chain.statuses = [null, processedErr]
    chain.blockhashValid = [false]
    const flow = createWalletTxFlow(deps({ finalityBudgetMs: 3000 }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')
    expect(store.load('capital', wallet.address)).not.toBeNull()
  })

  it('T-PD-10 F2/F6: a refused record survives leaving the screen and a restart; only dismissRefused() clears it', async () => {
    postResult = () => Promise.reject(new ApiError(422, 'REFERENCE_EXPIRED', 'x'))
    const flow = createWalletTxFlow(deps({ isPermanent: () => true }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('refused')
    flow.forget() // what leaving the screen, "Not now" or "Continue" call
    expect((store.load('capital', wallet.address) as PendingTx).stage).toBe('refused')
    const again = createWalletTxFlow(deps())
    again.resume()
    expect(again.getState()).toMatchObject({ signature: flow.getState().signature ?? again.getState().signature, status: 'refused' })
    await again.start({ amount: 1 })
    expect(chain.sent).toHaveLength(1) // no second payment while it is kept
    again.dismissRefused()
    expect(store.load('capital', wallet.address)).toBeNull()
    expect(again.getState().status).toBe('idle')
  })

  it('T-PD-10 F3: too close to its expiry when the wallet returns: the signed bytes are discarded, nothing saved or sent', async () => {
    let t = 1_000_000_000_000
    const flow = createWalletTxFlow(
      deps({
        now: () => t,
        prepare: async () => ({
          built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
          detail: { capital: { amountMicroUsd: 1, endsJourney: null, journey: 1, nonce: 'n'.repeat(32) } },
          expiresTs: t / 1000 + 400,
        }),
        sign: async (tx) => {
          t += 101_000 // a slow approval: 299 s left when the wallet returns
          return wallet.sign(tx)
        },
      }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState()).toMatchObject({ notSent: 'expiring', status: 'not-sent' })
    expect(chain.sent).toHaveLength(0)
    expect(store.load('capital', wallet.address)).toBeNull()
  })

  it('T-PD-10 F3: with 300 seconds or more left when the wallet returns, it is sent', async () => {
    const t = 1_000_000_000_000
    const flow = createWalletTxFlow(
      deps({
        now: () => t,
        prepare: async () => ({
          built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
          detail: { capital: { amountMicroUsd: 1, endsJourney: null, journey: 1, nonce: 'n'.repeat(32) } },
          expiresTs: t / 1000 + 300,
        }),
      }),
    )
    await flow.start({ amount: 1 })
    expect(chain.sent).toHaveLength(1)
  })

  it('T-PD-10 F5/F8: what is on screen is used only with 300 s left; otherwise ShowAgain, and nothing is fetched or signed', async () => {
    const nowMs = 1_000_000_000_000
    expect(() => assertShownIsUsable(nowMs / 1000 + 300, nowMs)).not.toThrow()
    expect(() => assertShownIsUsable(nowMs / 1000 + 299, nowMs)).toThrow(ShowAgain)
    let signed = false
    const flow = createWalletTxFlow(
      deps({
        prepare: async () => {
          assertShownIsUsable(nowMs / 1000 + 10, nowMs)
          throw new Error('unreachable')
        },
        sign: async (tx) => ((signed = true), tx),
      }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState().prepareError).toBeInstanceOf(ShowAgain)
    expect(signed).toBe(false)
    expect(chain.sent).toHaveLength(0)
  })

  it('records are per wallet', async () => {
    postResult = () => Promise.reject(new ApiError(0, 'NETWORK', 'x'))
    await createWalletTxFlow(deps()).start({ amount: 1 })
    expect(store.load('capital', labelAddress('someone') as Address)).toBeNull()
    expect(store.load('payment', wallet.address)).toBeNull()
  })
})

describe("T-PD-10 F1: a payment's record is never cleared on the RPC endpoint's word alone", () => {
  const verdict = (e: unknown) =>
    e instanceof ApiError ? (e.code === 'TX_NOT_FOUND' ? 'not-found' : e.code === 'TX_FAILED' ? 'failed' : null) : null
  const payDeps = (over: Partial<WalletTxFlowDeps<{ amount: number }, string>> = {}) =>
    deps({
      backendVerdict: verdict,
      kind: 'payment',
      prepare: async () => ({
        built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
        detail: {
          payment: {
            amountDisplay: '12.00',
            recipient: labelAddress('recipient'),
            reference: labelAddress('reference'),
            tokenSymbol: 'USDC',
          },
        },
      }),
      ...over,
    })
  /** One wrong answer from the endpoint: no status, blockhash not valid, and the re-read agrees. */
  const wrongAnswer = () => {
    chain.statuses = [null]
    chain.blockhashValid = [false]
  }

  it("the reviewer's probe: landed, verify answer lost, one wrong RPC answer, a second tap: one transfer", async () => {
    postResult = () => Promise.reject(new ApiError(0, 'NETWORK', 'answer lost'))
    const flow = createWalletTxFlow(payDeps())
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')

    wrongAnswer()
    postResult = () => Promise.reject(new ApiError(503, 'RPC_UNAVAILABLE', 'x'))
    await flow.checkAgain()
    expect(flow.getState().status).toBe('unconfirmed')
    expect(store.load('payment', wallet.address)).not.toBeNull()

    await flow.start({ amount: 1 }) // the second tap
    expect(chain.sent).toHaveLength(1)
    expect(flow.getState().status).toBe('unconfirmed')

    wrongAnswer()
    postResult = async () => 'granted' // the backend, on its own endpoints, finds the payment
    await flow.checkAgain()
    expect(flow.getState().status).toBe('done')
    expect(chain.sent).toHaveLength(1)
  })

  // T-PD-17 (b), changed from T-PD-10: a lookup miss does not prove it never landed, so expiry plus TX_NOT_FOUND no
  // longer clears the record. It stays, unresolved, and blocks a new signature.
  it('expiry plus TX_NOT_FOUND keeps the record unresolved; a second tap sends nothing', async () => {
    chain.sendError = new Error('network')
    wrongAnswer()
    postResult = () => Promise.reject(new ApiError(404, 'TX_NOT_FOUND', 'x'))
    const flow = createWalletTxFlow(payDeps())
    await flow.start({ amount: 1 })
    expect(posted).toHaveLength(1)
    expect(flow.getState().status).toBe('unconfirmed')
    expect(store.load('payment', wallet.address)).not.toBeNull()
    await flow.start({ amount: 1 })
    expect(posted).toHaveLength(1)
  })

  it('"failed on chain" only when the backend also answers TX_FAILED', async () => {
    chain.statuses = [{ confirmationStatus: 'finalized', err: { InstructionError: [1, 'x'] } }]
    postResult = () => Promise.reject(new ApiError(503, 'RPC_DISAGREEMENT', 'x'))
    const flow = createWalletTxFlow(payDeps())
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')
    expect(store.load('payment', wallet.address)).not.toBeNull()
    postResult = () => Promise.reject(new ApiError(422, 'TX_FAILED', 'x'))
    await flow.checkAgain()
    expect(flow.getState().status).toBe('failed-on-chain')
    expect(store.load('payment', wallet.address)).toBeNull()
  })

  it('an RPC "failed" that the backend does not find is not cleared (it may still land or be seen)', async () => {
    chain.statuses = [{ confirmationStatus: 'confirmed', err: { InstructionError: [1, 'x'] } }]
    postResult = () => Promise.reject(new ApiError(404, 'TX_NOT_FOUND', 'x'))
    const flow = createWalletTxFlow(payDeps())
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')
    expect(store.load('payment', wallet.address)).not.toBeNull()
  })
})

describe('T-PD-13: a restart moves 5 USDC, so its record too waits for the backend', () => {
  const verdict = (e: unknown) =>
    e instanceof ApiError ? (e.code === 'TX_NOT_FOUND' ? 'not-found' : e.code === 'TX_FAILED' ? 'failed' : null) : null
  it('one wrong RPC answer and an unreachable backend: the record is kept and a second tap sends nothing', async () => {
    postResult = () => Promise.reject(new ApiError(0, 'NETWORK', 'answer lost'))
    const flow = createWalletTxFlow(deps({ backendVerdict: verdict }))
    await flow.start({ amount: 1 })
    chain.statuses = [null]
    chain.blockhashValid = [false]
    postResult = () => Promise.reject(new ApiError(503, 'RPC_UNAVAILABLE', 'x'))
    await flow.checkAgain()
    expect(flow.getState().status).toBe('unconfirmed')
    expect(store.load('capital', wallet.address)).not.toBeNull()
    await flow.start({ amount: 1 })
    expect(chain.sent).toHaveLength(1)
  })
  // T-PD-17 (b), changed from T-PD-13: not cleared on expiry plus TX_NOT_FOUND; it stays unresolved.
  it('kept when the backend also says TX_NOT_FOUND after the expiry', async () => {
    chain.statuses = [null]
    chain.blockhashValid = [false]
    postResult = () => Promise.reject(new ApiError(404, 'TX_NOT_FOUND', 'x'))
    const flow = createWalletTxFlow(deps({ backendVerdict: verdict }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('unconfirmed')
    expect(store.load('capital', wallet.address)).not.toBeNull()
  })
})

describe('T-PD-14 P1.1: later lookups never erase earlier positive evidence', () => {
  const verdict = (e: unknown) =>
    e instanceof ApiError ? (e.code === 'TX_NOT_FOUND' ? 'not-found' : e.code === 'TX_FAILED' ? 'failed' : null) : null
  const payDeps = (over: Partial<WalletTxFlowDeps<{ amount: number }, string>> = {}) =>
    deps({
      backendVerdict: verdict,
      kind: 'payment',
      prepare: async () => ({
        built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
        detail: { payment: { amountDisplay: '12.00', recipient: labelAddress('recipient'), reference: labelAddress('reference'), tokenSymbol: 'USDC' } },
      }),
      ...over,
    })

  it('trace 1: finalized, verify 503; after a restart, missing history + invalid blockhash + 404: held, one send', async () => {
    postResult = () => Promise.reject(new ApiError(503, 'RPC_UNAVAILABLE', 'x'))
    const first = createWalletTxFlow(payDeps())
    await first.start({ amount: 1 })
    expect(first.getState().status).toBe('unconfirmed')
    const saved = store.load('payment', wallet.address)
    expect(saved !== null && saved !== 'unreadable' && saved.stage).toBe('final')

    // a restart over the same store; every later read now misses it
    chain.statuses = [null]
    chain.blockhashValid = [false]
    const bodies: string[] = []
    postResult = () => Promise.reject(new ApiError(404, 'TX_NOT_FOUND', 'x'))
    const second = createWalletTxFlow(payDeps({ post: async (p) => (bodies.push(p.signature), postResult()) }))
    second.resume()
    await second.checkAgain()
    expect(second.getState().status).toBe('held')
    expect(store.load('payment', wallet.address)).not.toBeNull()
    await second.start({ amount: 1 })
    expect(chain.sent).toHaveLength(1)
    expect(new Set(bodies)).toEqual(new Set([saved !== null && saved !== 'unreadable' ? saved.signature : '']))

    postResult = async () => 'granted'
    await second.checkAgain()
    expect(second.getState().status).toBe('done')
  })

  it('trace 2: a saved refusal survives Check again with missing history and 404; one send; removed only on purpose', async () => {
    postResult = () => Promise.reject(new ApiError(410, 'REFERENCE_EXPIRED', 'x'))
    const first = createWalletTxFlow(payDeps({ isPermanent: () => true }))
    await first.start({ amount: 1 })
    expect(first.getState().status).toBe('refused')

    chain.statuses = [null]
    chain.blockhashValid = [false]
    postResult = () => Promise.reject(new ApiError(404, 'TX_NOT_FOUND', 'x'))
    const second = createWalletTxFlow(payDeps({ isPermanent: () => true }))
    second.resume()
    await second.checkAgain()
    expect(second.getState().status).toBe('refused')
    const kept = store.load('payment', wallet.address)
    expect(kept !== null && kept !== 'unreadable' && kept.stage).toBe('refused')
    await second.start({ amount: 1 })
    expect(chain.sent).toHaveLength(1)
    second.dismissRefused()
    expect(store.load('payment', wallet.address)).toBeNull()
  })
})

describe('T-PD-15: our own simulation runs before the wallet opens', () => {
  it('a failed simulation: the wallet is not opened, nothing saved or sent, and the reason is kept', async () => {
    let opened = false
    const flow = createWalletTxFlow(
      deps({
        rpc: { ...fakeRpc(chain), simulate: async () => ({ err: 'InstructionError', unitsConsumed: 100_000 }) },
        sign: async (tx) => ((opened = true), wallet.sign(tx)),
      }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState()).toMatchObject({ notSent: 'simulation', status: 'not-sent' })
    expect(opened).toBe(false)
    expect(chain.sent).toHaveLength(0)
    expect(store.load('capital', wallet.address)).toBeNull()
  })
  it('a simulation that cannot be read (network) does not block: the wallet still checks it', async () => {
    const flow = createWalletTxFlow(
      deps({ rpc: { ...fakeRpc(chain), simulate: async () => Promise.reject(new Error('rpc timeout')) } }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('done')
    expect(chain.sent).toHaveLength(1)
  })
  it('a clean simulation goes on to the wallet', async () => {
    const flow = createWalletTxFlow(deps({ rpc: { ...fakeRpc(chain), simulate: async () => ({ err: null, unitsConsumed: 137_167 }) } }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('done')
  })
})

describe('T-PD-17 (a): the reviewed terms are on the flow from the moment the wallet opens', () => {
  it('awaiting the wallet, the state carries the prepared detail (fee and payee), and the saved record keeps it', async () => {
    const fee = { recipient: wallet.address, units: '5000000' }
    let seen: unknown = null
    const flow: ReturnType<typeof createWalletTxFlow<{ amount: number }, string>> = createWalletTxFlow(
      deps({
        prepare: async () => ({
          built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
          detail: { capital: { amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'n'.repeat(32), restartFee: fee } },
        }),
        sign: (tx): Promise<Transaction> => ((seen = flow.getState().reviewed), wallet.sign(tx)),
      }),
    )
    await flow.start({ amount: 1 })
    expect(seen).toEqual({ capital: { amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'n'.repeat(32), restartFee: fee } })
    expect(posted[0]!.capital!.restartFee).toEqual(fee)
  })
})

describe('T-PD-17 (b): evidence is never erased (QA T-PD-14 recheck P1.2 traces)', () => {
  const verdict = (e: unknown) =>
    e instanceof ApiError ? (e.code === 'TX_NOT_FOUND' ? 'not-found' : e.code === 'TX_FAILED' ? 'failed' : null) : null
  const restartAfterMisses = async () => {
    chain.statuses = [null]
    chain.blockhashValid = [false]
    postResult = () => Promise.reject(new ApiError(404, 'TX_NOT_FOUND', 'x'))
    const again = createWalletTxFlow(deps({ backendVerdict: verdict }))
    again.resume()
    await again.checkAgain()
    const afterCheck = again.getState().status
    await again.start({ amount: 1 })
    return Object.assign(again, { afterCheck })
  }

  it("trace 1: finalized but the 'final' save threw; 503; restart; missing history, invalid blockhash, 404: kept, one send", async () => {
    const s = store
    const throwing = { ...s, save: (p: PendingTx) => { if (p.stage === 'final') throw new Error('disk full'); s.save(p) } }
    postResult = () => Promise.reject(new ApiError(503, 'RPC_UNAVAILABLE', 'x'))
    const first = createWalletTxFlow(deps({ backendVerdict: verdict, store: throwing }))
    await first.start({ amount: 1 })
    expect(first.getState().status).toBe('unconfirmed')
    expect(store.load('capital', wallet.address)).not.toBeNull()

    const again = await restartAfterMisses()
    expect(store.load('capital', wallet.address)).not.toBeNull()
    expect(again.getState().status).toBe('unconfirmed')
    expect(chain.sent).toHaveLength(1)
  })

  it('a failed final save still counts as final in this session: a later 404 is held, never cleared', async () => {
    const s = store
    const throwing = { ...s, save: (p: PendingTx) => { if (p.stage === 'final') throw new Error('disk full'); s.save(p) } }
    postResult = () => Promise.reject(new ApiError(404, 'TX_NOT_FOUND', 'x'))
    const flow = createWalletTxFlow(deps({ backendVerdict: verdict, store: throwing }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('held')
    expect(store.load('capital', wallet.address)).not.toBeNull()
  })

  it('trace 2: confirmed (not finalized) before a restart is saved, and later misses never clear it: one send', async () => {
    chain.statuses = [{ confirmationStatus: 'confirmed', err: null }]
    postResult = () => Promise.reject(new ApiError(503, 'RPC_UNAVAILABLE', 'x'))
    const first = createWalletTxFlow(deps({ backendVerdict: verdict }))
    await first.start({ amount: 1 })
    expect(first.getState().status).toBe('unconfirmed')
    const saved = store.load('capital', wallet.address)
    expect(saved !== null && saved !== 'unreadable' && saved.stage).toBe('landed')

    const again = await restartAfterMisses()
    expect(again.afterCheck).toBe('held')
    const kept = store.load('capital', wallet.address)
    expect(kept !== null && kept !== 'unreadable' && kept.stage).toBe('landed')
    expect(chain.sent).toHaveLength(1)
  })

  it('without a backend verdict too, expiry never clears a send', async () => {
    chain.statuses = [null]
    chain.blockhashValid = [false]
    const flow = createWalletTxFlow(deps())
    await flow.start({ amount: 1 })
    expect(store.load('capital', wallet.address)).not.toBeNull()
    expect(flow.getState().status).not.toBe('expired')
  })

  it('positive reconciliation still clears: the backend records it', async () => {
    const again = await restartAfterMisses()
    postResult = async () => 'recorded'
    chain.statuses = [null]
    chain.blockhashValid = [false]
    await again.checkAgain()
    expect(again.getState().status).toBe('done')
    expect(store.load('capital', wallet.address)).toBeNull()
  })
})

describe('T-PD-17 (c): after a possibly paid refusal the receipt stays, and a submitted nonce is never signed again', () => {
  const verdict = (e: unknown) =>
    e instanceof ApiError ? (e.code === 'TX_NOT_FOUND' ? 'not-found' : e.code === 'TX_FAILED' ? 'failed' : null) : null
  const paidPrepare = async () => ({
    built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
    detail: {
      capital: { amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'p'.repeat(32), restartFee: { recipient: wallet.address, units: '5000000' } },
    },
  })
  const paidDeps = (over: Partial<WalletTxFlowDeps<{ amount: number }, string>> = {}) =>
    deps({
      backendVerdict: verdict,
      isPermanent: (e) => e instanceof ApiError && e.status === 409,
      mayHaveMovedFunds: (p) => !!p.capital?.restartFee,
      prepare: paidPrepare,
      submissionId: (d) => d.capital?.nonce ?? null,
      ...over,
    })

  it('final + permanent refusal of a paid restart: dismiss keeps it; relaunch and Check again: no second signing', async () => {
    postResult = () => Promise.reject(new ApiError(409, 'CAPITAL_ALREADY_COMMITTED', 'x'))
    let signings = 0
    const flow = createWalletTxFlow(paidDeps({ sign: (tx) => (signings++, wallet.sign(tx)) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('refused')
    flow.dismissRefused()
    expect(store.load('capital', wallet.address)).not.toBeNull()

    const relaunched = createWalletTxFlow(paidDeps({ sign: (tx) => (signings++, wallet.sign(tx)) }))
    relaunched.resume()
    expect(relaunched.getState().status).toBe('refused')
    await relaunched.checkAgain()
    await relaunched.start({ amount: 1 })
    expect(signings).toBe(1)
    expect(chain.sent).toHaveLength(1)
    expect(relaunched.getState().signature).toBe(posted[0]!.signature)
  })

  it('a free refusal may be dismissed, but its nonce is never signed again: the note must be shown anew', async () => {
    const freePrepare = async () => ({
      built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
      detail: { capital: { amountMicroUsd: 1, endsJourney: null, journey: 1, nonce: 'f'.repeat(32), restartFee: null } },
    })
    postResult = () => Promise.reject(new ApiError(409, 'CAPITAL_NONCE_EXPIRED', 'x'))
    let signings = 0
    const flow = createWalletTxFlow(paidDeps({ prepare: freePrepare, sign: (tx) => (signings++, wallet.sign(tx)) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('refused')
    flow.dismissRefused()
    expect(store.load('capital', wallet.address)).toBeNull()
    await flow.start({ amount: 1 }) // the same cached note
    expect(signings).toBe(1)
    expect(flow.getState().prepareError).toBeInstanceOf(ShowAgain)
  })

  it('an unreadable record is cleared only by the explicit "I have checked" action', async () => {
    const kv = memoryKv()
    kv.set(`wallet-tx-v1:capital:${wallet.address}`, '{not json')
    const flow = createWalletTxFlow(deps({ store: createKvPendingTxStore(kv) }))
    flow.resume()
    flow.dismissRefused()
    flow.forget()
    flow.resume()
    expect(flow.getState().status).toBe('unknown')
    flow.clearUnreadable()
    flow.resume()
    expect(flow.getState().status).toBe('idle')
  })
})

describe('T-PD-18: the reviewed terms are dropped when an approval ends unsent', () => {
  const paid = async () => ({
    built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
    detail: { capital: { amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'r'.repeat(32), restartFee: { recipient: wallet.address, units: '5000000' } } },
  })
  it('declined in the wallet: reviewed is null', async () => {
    const flow = createWalletTxFlow(deps({ prepare: paid, sign: async () => Promise.reject({ code: 'ERROR_ASSOCIATION_CANCELLED' }) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('declined')
    expect(flow.getState().reviewed).toBeNull()
  })
  it('no answer (timeout): reviewed is null', async () => {
    const flow = createWalletTxFlow(deps({ prepare: paid, sign: async () => Promise.reject(new Error('timeout')) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('no-answer')
    expect(flow.getState().reviewed).toBeNull()
  })
  it('not sent (the wallet changed it): reviewed is null', async () => {
    connected = wallet.address
    const flow = createWalletTxFlow(
      deps({ prepare: paid, sign: async (tx) => ((connected = labelAddress('other')), wallet.sign(tx)) }),
    )
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('not-sent')
    expect(flow.getState().reviewed).toBeNull()
  })
})

describe('T-PD-22: the journey in force named by a refusal is saved with it, and used instead of the earlier one', () => {
  const held = (cj: number | null) =>
    new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x', null, {
      code: 'RESTART_FEE_UNMATCHED',
      ...(cj !== null ? { current_journey: cj } : {}),
    })
  const paidDeps = (over: Partial<WalletTxFlowDeps<{ amount: number }, string>> = {}) =>
    deps({
      isPermanent: (e) => e instanceof ApiError && e.status === 409,
      mayHaveMovedFunds: () => true,
      prepare: async () => ({
        built: buildCommitmentTransaction({ lifetime: LIFETIME, memo: MEMO, wallet: wallet.address }),
        detail: {
          capital: { amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'h'.repeat(32), restartFee: { recipient: wallet.address, units: '5000000' } },
        },
      }),
      refusedJourney: currentJourneyOf,
      ...over,
    })

  it('commit 409 RESTART_FEE_UNMATCHED with current_journey 2: refused, the receipt and journey 2 kept across a relaunch', async () => {
    postResult = () => Promise.reject(held(2))
    const flow = createWalletTxFlow(paidDeps())
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('refused')
    expect(flow.getState().pending?.refusedJourney).toBe(2)
    const relaunched = createWalletTxFlow(paidDeps())
    relaunched.resume()
    expect(relaunched.getState()).toMatchObject({ signature: posted[0]!.signature, status: 'refused' })
    expect(relaunched.getState().pending?.refusedJourney).toBe(2)
  })

  it('a lost race (CAPITAL_ALREADY_COMMITTED, another signature won) saves the journey the server names', async () => {
    postResult = () =>
      Promise.reject(new ApiError(409, 'CAPITAL_ALREADY_COMMITTED', 'x', null, { current_journey: 2 }))
    const flow = createWalletTxFlow(paidDeps({ alreadyDone: async () => null }))
    await flow.start({ amount: 1 })
    expect(flow.getState().status).toBe('refused')
    expect(flow.getState().pending?.refusedJourney).toBe(2)
  })

  it('Check again keeps the receipt and takes a newer journey from the newer answer; no second signing or send', async () => {
    postResult = () => Promise.reject(held(null))
    let signings = 0
    const flow = createWalletTxFlow(paidDeps({ sign: (tx) => (signings++, wallet.sign(tx)) }))
    await flow.start({ amount: 1 })
    expect(flow.getState().pending?.refusedJourney).toBeUndefined()
    postResult = () => Promise.reject(held(3))
    await flow.checkAgain()
    expect(flow.getState().status).toBe('refused')
    expect(flow.getState().pending?.refusedJourney).toBe(3)
    expect((store.load('capital', wallet.address) as PendingTx).refusedJourney).toBe(3)
    expect(signings).toBe(1)
    expect(chain.sent).toHaveLength(1)
  })
})

describe('T-PD-30 (finding 1): a restart held when re-asked right before the wallet opens is never signed', () => {
  it('prepare re-asks, the server answers the hold: no signing, no send, the hold is the prepare error', async () => {
    const { recheckRestart } = await import('./restart-recheck')
    const hold = new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x', null, { current_journey: 1 })
    let signings = 0
    const note = {
      amountMicroUsd: 1,
      endsJourney: 1,
      expiresTs: 9_999_999_999,
      journey: 2,
      memo: MEMO,
      nonce: 'r'.repeat(32),
      restartFee: null,
    }
    const flow = createWalletTxFlow(
      deps({
        prepare: async () => {
          await recheckRestart(note, async () => Promise.reject(hold))
          throw new Error('unreachable')
        },
        sign: (tx) => (signings++, wallet.sign(tx)),
      }),
    )
    await flow.start({ amount: 1 })
    expect(signings).toBe(0)
    expect(chain.sent).toHaveLength(0)
    expect(flow.getState().prepareError).toBe(hold)
    expect(flow.getState().status).toBe('idle')
  })
})
