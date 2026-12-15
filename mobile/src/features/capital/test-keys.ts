// Test helpers (not shipped logic): addresses and blockhashes derived from a label, so no real wallet address is ever
// written into a file, and real Ed25519 key pairs for signing in tests.

import {
  type Address,
  getAddressDecoder,
  getBase58Decoder,
  signBytes,
  generateKeyPair,
  getAddressFromPublicKey,
  type Transaction,
} from '@solana/kit'
import { createHash } from 'node:crypto'

function digest(label: string): Uint8Array {
  return new Uint8Array(createHash('sha256').update(label, 'utf8').digest())
}

/** A syntactically valid address made from a label (not on the curve in general; never anyone's wallet). */
export function labelAddress(label: string): Address {
  return getAddressDecoder().decode(digest(`address:${label}`))
}

export function labelBlockhash(label: string): string {
  return getBase58Decoder().decode(digest(`blockhash:${label}`))
}

export interface TestWallet {
  address: string
  /** Signs exactly like a wallet: one signature slot, for this wallet, over the message bytes. */
  sign(tx: Transaction): Promise<Transaction>
  signBytes(bytes: Uint8Array): Promise<Uint8Array>
}

export async function testWallet(): Promise<TestWallet> {
  const keys = await generateKeyPair()
  const address = await getAddressFromPublicKey(keys.publicKey)
  const sb = async (bytes: Uint8Array) => new Uint8Array(await signBytes(keys.privateKey, bytes))
  return {
    address,
    async sign(tx) {
      const signature = await sb(new Uint8Array(tx.messageBytes))
      return { ...tx, signatures: { ...tx.signatures, [address]: signature } } as Transaction
    },
    signBytes: sb,
  }
}
