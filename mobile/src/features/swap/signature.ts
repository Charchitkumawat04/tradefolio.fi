// Local transaction id and Ed25519 check of the wallet's signature (T-A5-05: SW-04, SW-05). The transaction id on
// Solana is the base58 of the fee payer's signature, so it is derived here from the bytes the wallet returned and never
// taken from Jupiter. Uses WebCrypto (react-native-quick-crypto on the device). Pure; no React imports.

import { type Address, getBase58Decoder, getPublicKeyFromAddress, verifySignature } from '@solana/kit'

export function signatureToBase58(signature: Uint8Array): string {
  return getBase58Decoder().decode(signature)
}

export type SignatureVerifier = (wallet: string, message: Uint8Array, signature: Uint8Array) => Promise<boolean>

export const verifyWalletSignature: SignatureVerifier = async (wallet, message, signature) => {
  if (signature.length !== 64) return false
  try {
    const key = await getPublicKeyFromAddress(wallet as Address)
    return await verifySignature(key, signature as never, message)
  } catch {
    return false
  }
}
