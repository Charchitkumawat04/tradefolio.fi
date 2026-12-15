// Decodes a compiled Solana transaction message into plain instructions (program, accounts with their signer and
// writable flags, data), so the commitment and the payment can each be checked against the one exact shape they may
// have before the wallet is asked to sign, and again on the bytes the wallet returns (T-PD-04). Static accounts only:
// a message that uses address lookup tables is refused. Pure; no React imports.

import { getCompiledTransactionMessageDecoder } from '@solana/kit'

export interface PlainAccount {
  address: string
  signer: boolean
  writable: boolean
}

export interface PlainInstruction {
  program: string
  accounts: PlainAccount[]
  data: Uint8Array
}

export interface PlainMessage {
  version: 0 | 'legacy'
  feePayer: string
  signers: string[]
  blockhash: string
  instructions: PlainInstruction[]
  /** Every account of the message with its role (T-PD-12: an added instruction may not make another one writable). */
  accounts: PlainAccount[]
}

export class TxShapeError extends Error {
  constructor(public readonly detail: string) {
    super(`transaction shape: ${detail}`)
    this.name = 'TxShapeError'
  }
}

const fail = (detail: string): never => {
  throw new TxShapeError(detail)
}

export function decodeMessage(messageBytes: Uint8Array): PlainMessage {
  let msg: ReturnType<ReturnType<typeof getCompiledTransactionMessageDecoder>['decode']>
  try {
    msg = getCompiledTransactionMessageDecoder().decode(messageBytes)
  } catch {
    return fail('message does not decode')
  }
  if (msg.version !== 0 && msg.version !== 'legacy') fail('message version is not supported')
  const m = msg as typeof msg & {
    header: { numSignerAccounts: number; numReadonlySignerAccounts: number; numReadonlyNonSignerAccounts: number }
    staticAccounts: readonly string[]
    instructions: readonly { programAddressIndex: number; accountIndices?: readonly number[]; data?: Uint8Array }[]
    addressTableLookups?: readonly unknown[]
    lifetimeToken: string
  }
  if ((m.addressTableLookups?.length ?? 0) > 0) fail('address lookup tables are not allowed')
  const keys = m.staticAccounts
  const n = keys.length
  const h = m.header
  if (n === 0 || h.numSignerAccounts < 1 || h.numSignerAccounts > n) fail('bad header')
  if (new Set(keys).size !== n) fail('an account is listed twice')
  const role = (i: number): PlainAccount => ({
    address: keys[i] as string,
    signer: i < h.numSignerAccounts,
    writable: i < h.numSignerAccounts ? i < h.numSignerAccounts - h.numReadonlySignerAccounts : i < n - h.numReadonlyNonSignerAccounts,
  })
  const instructions = m.instructions.map((ix) => {
    const program = keys[ix.programAddressIndex]
    if (program === undefined) fail('program index out of range')
    return {
      accounts: (ix.accountIndices ?? []).map((i) => {
        if (i >= n) fail('account index out of range')
        return role(i)
      }),
      data: new Uint8Array(ix.data ?? new Uint8Array()),
      program: program as string,
    }
  })
  return {
    accounts: keys.map((_, i) => role(i)),
    blockhash: m.lifetimeToken,
    feePayer: keys[0] as string,
    instructions,
    signers: keys.slice(0, h.numSignerAccounts) as string[],
    version: msg.version as 0 | 'legacy',
  }
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
