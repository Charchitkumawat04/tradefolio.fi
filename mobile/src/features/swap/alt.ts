// Address lookup tables (T-A5-05, SW-01). A v0 transaction may load accounts from lookup tables; the app resolves
// them from mainnet state it reads itself (chain.ts, never from Jupiter) and only then validates account roles.
// Fails closed: an unknown, inactive, malformed or out-of-bounds table reference, or any address that occurs twice in
// the resolved account list, is a VERIFY_FAILED with reason ALT. Pure; no React imports.

import { getAddressDecoder } from '@solana/kit'

import { verifyFail } from './errors'

export const ADDRESS_LOOKUP_TABLE_PROGRAM = 'AddressLookupTab1e1111111111111111111111111'
const LOOKUP_TABLE_META_SIZE = 56
const LOOKUP_TABLE_TYPE = 1 // ProgramState::LookupTable
const ACTIVE = 0xffff_ffff_ffff_ffffn // deactivation_slot of an active table

export interface LookupTableAccount {
  owner: string
  data: Uint8Array
}

export interface CompiledLookup {
  lookupTableAddress: string
  writableIndexes: readonly number[]
  readonlyIndexes: readonly number[]
}

export interface ResolvedAccount {
  address: string
  signer: boolean
  writable: boolean
  fromLookup: boolean
}

// Parses an on-chain lookup table account (owner + raw data). Returns its address list; throws ALT on anything odd.
export function parseLookupTable(account: LookupTableAccount): string[] {
  if (account.owner !== ADDRESS_LOOKUP_TABLE_PROGRAM) verifyFail('ALT', 'lookup table has the wrong owner')
  const d = account.data
  if (d.length < LOOKUP_TABLE_META_SIZE || (d.length - LOOKUP_TABLE_META_SIZE) % 32 !== 0)
    verifyFail('ALT', 'lookup table size')
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength)
  if (view.getUint32(0, true) !== LOOKUP_TABLE_TYPE) verifyFail('ALT', 'not a lookup table')
  if (view.getBigUint64(4, true) !== ACTIVE) verifyFail('ALT', 'lookup table is deactivated')
  const dec = getAddressDecoder()
  const out: string[] = []
  for (let o = LOOKUP_TABLE_META_SIZE; o < d.length; o += 32) out.push(dec.decode(d.subarray(o, o + 32)))
  return out
}

// Builds the full account list of a compiled message in runtime order: static keys, then every table's writable
// entries (table order), then every table's read-only entries (table order). Privileges follow the message header.
export function resolveMessageAccounts(input: {
  staticAccounts: readonly string[]
  header: { numSignerAccounts: number; numReadonlySignerAccounts: number; numReadonlyNonSignerAccounts: number }
  lookups: readonly CompiledLookup[]
  tables: ReadonlyMap<string, readonly string[]>
}): ResolvedAccount[] {
  const { staticAccounts, header, lookups, tables } = input
  const n = staticAccounts.length
  const out: ResolvedAccount[] = staticAccounts.map((address, i) => ({
    address,
    fromLookup: false,
    signer: i < header.numSignerAccounts,
    writable:
      i < header.numSignerAccounts
        ? i < header.numSignerAccounts - header.numReadonlySignerAccounts
        : i < n - header.numReadonlyNonSignerAccounts,
  }))
  const take = (writable: boolean) => {
    for (const l of lookups) {
      const table = tables.get(l.lookupTableAddress)
      if (!table) verifyFail('ALT', 'lookup table was not resolved')
      for (const idx of writable ? l.writableIndexes : l.readonlyIndexes) {
        const address = table[idx]
        if (address === undefined) verifyFail('ALT', 'lookup index out of bounds')
        out.push({ address, fromLookup: true, signer: false, writable })
      }
    }
  }
  take(true)
  take(false)
  const seen = new Set<string>()
  for (const a of out) {
    if (seen.has(a.address)) verifyFail('ALT', 'an account occurs twice in the resolved message')
    seen.add(a.address)
  }
  return out
}
