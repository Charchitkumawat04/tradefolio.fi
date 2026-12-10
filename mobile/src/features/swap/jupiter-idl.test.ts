// The ABI constants the app decodes must match Jupiter v6's published on-chain IDL, pinned by SHA-256 (T-A6-03 review).
// __fixtures__/jupiter_v6_idl.json was read with getAccountInfo from IDL account C88XWfp26heEmDkmfSzeXP7Fd7GQJ2j9dDTUsyiZbUTa
// (2026-12-10 UTC), zlib-inflated, unmodified.

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { type Address, getProgramDerivedAddress } from '@solana/kit'
import { describe, expect, it } from 'vitest'

import {
  AUDITED_SWAP_VARIANTS,
  DISC_ROUTE_V2,
  DISC_SHARED_ROUTE_V2,
  JUPITER_EVENT_AUTHORITY,
  JUPITER_IDL_SHA256,
  JUPITER_V6_PROGRAM,
  ROUTE_ARGS,
  ROUTE_V2_ACCOUNTS,
  SHARED_ROUTE_V2_ACCOUNTS,
} from './jupiter-idl'
import { fixtures } from './__fixtures__'
import { ADAPTER_SCHEMAS, programAuthority } from './route'
import { deriveAssociatedTokenAddress } from './verify'
import { SOL_MINT } from './tokens'

const raw = readFileSync(path.join(__dirname, '__fixtures__/jupiter_v6_idl.json'))
type Idl = {
  address: string
  instructions: {
    name: string
    discriminator: number[]
    accounts: { name: string; address?: string }[]
    args: { name: string }[]
  }[]
  types: { name: string; type: { variants?: { name: string; fields?: { name: string; type: unknown }[] }[] } }[]
}
const idl = JSON.parse(raw.toString('utf8')) as Idl
const hex = (b: number[]) => b.map((x) => x.toString(16).padStart(2, '0')).join('')

describe('pinned Jupiter v6 IDL', () => {
  it('has the SHA-256 recorded in docs/security/SWAP_REVIEW.md', () => {
    expect(createHash('sha256').update(raw).digest('hex')).toBe(JUPITER_IDL_SHA256)
    expect(idl.address).toBe(JUPITER_V6_PROGRAM)
  })

  it.each([
    ['route_v2', DISC_ROUTE_V2, ROUTE_V2_ACCOUNTS, 0],
    ['shared_accounts_route_v2', DISC_SHARED_ROUTE_V2, SHARED_ROUTE_V2_ACCOUNTS, 1],
  ] as const)('%s: discriminator, account order and args match', (name, disc, accounts, idArg) => {
    const ix = idl.instructions.find((i) => i.name === name)!
    expect(hex(ix.discriminator)).toBe(disc)
    expect(ix.accounts.map((a) => a.name)).toEqual([...accounts])
    expect(ix.accounts.find((a) => a.name === 'event_authority')?.address).toBe(JUPITER_EVENT_AUTHORITY)
    expect(ix.args.map((a) => a.name)).toEqual([...(idArg ? ['id'] : []), ...ROUTE_ARGS])
  })

  it('every audited Swap variant has the IDL index, name and field layout the decoder assumes', () => {
    const variants = idl.types.find((t) => t.name === 'Swap')!.type.variants!
    const fieldKind = (t: unknown) =>
      t === 'bool'
        ? 'bool'
        : JSON.stringify(t) === JSON.stringify({ defined: { name: 'RemainingAccountsInfo' } })
          ? 'remaining_accounts_info'
          : JSON.stringify(t) === JSON.stringify({ option: { defined: { name: 'RemainingAccountsInfo' } } })
            ? 'option_remaining_accounts_info'
            : `unsupported ${JSON.stringify(t)}`
    for (const [index, spec] of Object.entries(AUDITED_SWAP_VARIANTS)) {
      const v = variants[Number(index)]!
      expect(v.name).toBe(spec.name)
      expect((v.fields ?? []).map((f) => fieldKind(f.type))).toEqual([...spec.fields])
    }
    const step = idl.types.find((t) => t.name === 'RoutePlanStepV2') as unknown as {
      type: { fields: { name: string; type: unknown }[] }
    }
    expect(step.type.fields.map((f) => [f.name, f.type])).toEqual([
      ['swap', { defined: { name: 'Swap' } }],
      ['bps', 'u16'],
      ['input_index', 'u8'],
      ['output_index', 'u8'],
    ])
  })

  it('every audited adapter schema refers to an audited variant', () => {
    for (const s of ADAPTER_SCHEMAS) expect(AUDITED_SWAP_VARIANTS[s.variant]).toBeDefined()
  })
})

describe('derived Jupiter accounts used as pins', () => {
  it('event authority = PDA("__event_authority"); program authority 10 = the recorded shared-route authority', async () => {
    const [ev] = await getProgramDerivedAddress({
      programAddress: JUPITER_V6_PROGRAM as Address,
      seeds: [new TextEncoder().encode('__event_authority')],
    })
    expect(ev).toBe(JUPITER_EVENT_AUTHORITY)
    expect(await programAuthority(10)).toBe('69yhtoJR4JYPPABZcSNkzuqbaFbwHsCkja1sP1Q2aVT5')
  })

  it('the route_v2 platform-fee account is ATA(fee owner, wSOL) and is that token account on-chain (recorded)', async () => {
    expect(await deriveAssociatedTokenAddress('GP8StUXNYSZjPikyRsvkTbvRV1GBxMErb59cpeCJnDf1', SOL_MINT)).toBe(
      'GyY4VgEpJQhiKZRAJJmoM4hv5Q2xC4pvX68MGrGidxyG',
    )
    const rec = fixtures.rpcFeeAccounts as unknown as {
      response: { result: { value: { owner: string; data: { parsed: { info: { mint: string; owner: string } } } }[] } }
    }
    const [fee] = rec.response.result.value
    expect(fee!.owner).toBe('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
    expect(fee!.data.parsed.info).toMatchObject({
      mint: SOL_MINT,
      owner: 'GP8StUXNYSZjPikyRsvkTbvRV1GBxMErb59cpeCJnDf1',
    })
  })

  it('every pinned adapter program was an executable upgradeable program when recorded', () => {
    const rec = fixtures.rpcAdapterPrograms as unknown as {
      request: { params: [string[]] }
      response: { result: { value: { executable: boolean; owner: string }[] } }
    }
    const pinned = new Set(ADAPTER_SCHEMAS.flatMap((s) => s.programs))
    expect(new Set(rec.request.params[0])).toEqual(pinned)
    for (const v of rec.response.result.value) {
      expect(v.executable).toBe(true)
      expect(v.owner).toBe('BPFLoaderUpgradeab1e11111111111111111111111')
    }
  })
})
