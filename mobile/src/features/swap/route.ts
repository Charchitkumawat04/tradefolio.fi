// Positional decoding of the Jupiter v6 exact-in route instruction (T-A5-05, SW-01), against the pinned IDL subset in
// jupiter-idl.ts. Every account the instruction passes is given a role, and the role is checked:
//
//  - named accounts (IDL order): exact signer / source / destination / mint / token-program roles and privileges, the
//    optional destination override (None or the wallet's own destination only), the event authority and program;
//  - the route plan (Vec<RoutePlanStepV2>) is decoded completely; only audited `Swap` variants are accepted;
//  - the remaining accounts are partitioned into: the platform-fee account, one segment per route step, and Jupiter's
//    optional trailing marker. Each step's segment must match an AUDITED ADAPTER SCHEMA: a pinned program and a role
//    for every position (taken from the recorded Metis routes in __fixtures__);
//  - the wallet and its token accounts may appear only in positions whose role is exactly theirs. In the shared-accounts
//    route they may not appear in any step at all (the steps then use Jupiter's own program token accounts), so no AMM
//    receives the wallet's signer privilege.
//
// Anything that cannot be bounded fails closed with a reason code. This does not prove what an adapter program does
// on-chain; it bounds which accounts the wallet's signature is exposed to and pins the programs that receive them.

import { type Address, getProgramDerivedAddress } from '@solana/kit'

import { verifyFail } from './errors'
import {
  AUDITED_SWAP_VARIANTS,
  DISC_ROUTE_V2,
  DISC_SHARED_ROUTE_V2,
  JUPITER_EVENT_AUTHORITY,
  JUPITER_V6_PROGRAM,
  type SwapField,
} from './jupiter-idl'

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
export const SYSVAR_INSTRUCTIONS = 'Sysvar1nstructions1111111111111111111111111'
// Jupiter's trailing read-only marker account, present in every recorded route.
export const JUPITER_TRAILING_MARKER = 'jitodontfront1111111111111111JustUseJupiter'
// Owner of the platform-fee token accounts in the recorded route_v2 order: GyY4… is ATA(GP8St…, wSOL) and its on-chain
// state (token account, mint wSOL, owner GP8St…) is recorded in __fixtures__/rpc_fee_accounts.json.
export const JUPITER_FEE_OWNER = 'GP8StUXNYSZjPikyRsvkTbvRV1GBxMErb59cpeCJnDf1'
// Release cap on the platform fee carried in the instruction (recorded orders: 2 bps).
export const MAX_PLATFORM_FEE_BPS = 10
const MAX_ROUTE_STEPS = 6
const MAX_ACCOUNT_SLICES = 8

// ---------------------------------------------------------------------------------------------------------------
// Instruction data

export interface RouteStep {
  variant: number
  name: string
  aToB: boolean | null
  bps: number
  inputIndex: number
  outputIndex: number
}

export interface DecodedRoute {
  kind: 'route_v2' | 'shared_accounts_route_v2'
  id: number | null
  inAmount: bigint
  quotedOutAmount: bigint
  slippageBps: number
  platformFeeBps: number
  positiveSlippageBps: number
  steps: RouteStep[]
}

function reader(data: Uint8Array) {
  let o = 0
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const need = (n: number) => {
    if (o + n > data.length) verifyFail('ROUTE_LAYOUT', 'route data too short')
  }
  return {
    bool(): boolean {
      need(1)
      const v = data[o++]
      if (v !== 0 && v !== 1) verifyFail('ROUTE_LAYOUT', 'invalid bool')
      return v === 1
    },
    done: () => o === data.length,
    u16(): number {
      need(2)
      const v = view.getUint16(o, true)
      o += 2
      return v
    },
    u32(): number {
      need(4)
      const v = view.getUint32(o, true)
      o += 4
      return v
    },
    u64(): bigint {
      need(8)
      const v = view.getBigUint64(o, true)
      o += 8
      return v
    },
    u8(): number {
      need(1)
      return data[o++]!
    },
  }
}

function readRemainingAccountsInfo(r: ReturnType<typeof reader>): number {
  const n = r.u32()
  if (n > MAX_ACCOUNT_SLICES) verifyFail('ROUTE_LAYOUT', 'too many account slices')
  for (let i = 0; i < n; i++) {
    r.u8()
    r.u8()
  }
  return n
}

export function decodeRouteData(data: Uint8Array): DecodedRoute {
  let disc = ''
  for (let i = 0; i < 8 && i < data.length; i++) disc += data[i]!.toString(16).padStart(2, '0')
  const kind = disc === DISC_ROUTE_V2 ? 'route_v2' : disc === DISC_SHARED_ROUTE_V2 ? 'shared_accounts_route_v2' : null
  if (!kind) verifyFail('ROUTE_LAYOUT', 'swap instruction is not an exact-in v2 route')
  const r = reader(data.subarray(8))
  const id = kind === 'shared_accounts_route_v2' ? r.u8() : null
  const inAmount = r.u64()
  const quotedOutAmount = r.u64()
  const slippageBps = r.u16()
  const platformFeeBps = r.u16()
  const positiveSlippageBps = r.u16()
  const n = r.u32()
  if (n < 1 || n > MAX_ROUTE_STEPS) verifyFail('ROUTE_LAYOUT', 'route step count out of range')
  const steps: RouteStep[] = []
  for (let i = 0; i < n; i++) {
    const variant = r.u8()
    const spec = AUDITED_SWAP_VARIANTS[variant]
    if (!spec) verifyFail('ADAPTER', `route step uses an unaudited adapter (variant ${variant})`)
    let aToB: boolean | null = null
    for (const field of spec.fields as readonly SwapField[]) {
      if (field === 'bool') aToB = r.bool()
      else if (field === 'remaining_accounts_info') {
        if (readRemainingAccountsInfo(r) !== 0)
          verifyFail('ADAPTER', 'adapter remaining-accounts slices are not supported')
      } else {
        const tag = r.u8()
        if (tag > 1) verifyFail('ROUTE_LAYOUT', 'invalid option tag')
        if (tag === 1) verifyFail('ADAPTER', 'adapter remaining-accounts slices are not supported')
      }
    }
    const bps = r.u16()
    if (bps < 1 || bps > 10_000) verifyFail('ROUTE_LAYOUT', 'route step share out of range')
    steps.push({ aToB, bps, inputIndex: r.u8(), name: spec.name, outputIndex: r.u8(), variant })
  }
  if (!r.done()) verifyFail('ROUTE_LAYOUT', 'trailing bytes after the route plan')
  return { id, inAmount, kind, platformFeeBps, positiveSlippageBps, quotedOutAmount, slippageBps, steps }
}

// ---------------------------------------------------------------------------------------------------------------
// Audited adapter schemas (account roles per position, from the recorded Metis routes)

type Role =
  | 'program' // the adapter program; must be one of the schema's pinned programs
  | 'user' // route_v2: the wallet (signer); shared: Jupiter's program authority
  | 'in' // the step's input token account
  | 'out' // the step's output token account
  | 'tokenA' // in if aToB, else out (Whirlpool)
  | 'tokenB' // out if aToB, else in (Whirlpool)
  | 'mint'
  | 'tokenProgram' // legacy SPL Token only
  | 'any' // pool / vault / oracle / tick or bin array: any address except the wallet and its token accounts
  | { const: string }

export interface AdapterSchema {
  variant: number
  programs: readonly string[]
  fixed: readonly Role[] // position 0 is the program
  // A variable list of `any` accounts (tick / bin arrays) of min..max length, then Jupiter's program id as terminator.
  tail: { min: number; max: number } | null
}

const DLMM_PRO = 'dPro1D5wiqnGMH8vMDG23jh35btTHoWdyqXjqkqxe8n'
const RAYDIUM_CLMM = 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK'
const PANCAKESWAP_CLMM = 'HpNfyc2Saw7RKkQd8nEL4khUcuPhQ7WwY1B2qjx8jxFq' // Raydium CLMM fork, routed via the same variant
const ORCA_WHIRLPOOL = 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc'
const BYREAL_CLMM = 'REALQqNEomY6cQGZJUGwywTBD2UmDT32rZcNnfxQ5N2'
const OBSIDIAN = 'HBVw6bZtcCaezhcBrmfyXBSBRWCdv72271xQ4GPvms2z'
const DLMM_PRO_EVENT_AUTHORITY = '6D8NF9HL6eTrheURXz9fLvrL1L7Uzfy5JAA2bCAUEN13' // PDA("__event_authority") of DLMM Pro

const TAIL = { max: 5, min: 1 }

export const ADAPTER_SCHEMAS: readonly AdapterSchema[] = [
  {
    // MeteoraDlmmPro, recorded SOL→USDC (route_v2) step 1
    fixed: [
      'program',
      'any', // lb_pair
      'any',
      { const: DLMM_PRO }, // optional account: None
      'any', // reserve
      'any', // reserve
      'in',
      'out',
      { const: DLMM_PRO }, // optional account: None
      'mint',
      'mint',
      'any', // oracle
      'user',
      'tokenProgram',
      'tokenProgram',
      { const: MEMO_PROGRAM },
      { const: DLMM_PRO_EVENT_AUTHORITY },
      { const: DLMM_PRO },
    ],
    programs: [DLMM_PRO],
    tail: TAIL, // bin arrays
    variant: 210,
  },
  {
    // RaydiumClmm, recorded SOL→USDC steps 2 (Raydium) and 3 (PancakeSwap)
    fixed: ['program', 'user', 'any', 'any', 'in', 'out', 'any', 'any', 'any', 'tokenProgram'],
    programs: [RAYDIUM_CLMM, PANCAKESWAP_CLMM],
    tail: TAIL, // tick arrays
    variant: 26,
  },
  {
    // WhirlpoolSwapV2, recorded USDC→SOL (shared) step 1
    fixed: [
      'program',
      'tokenProgram',
      'tokenProgram',
      { const: MEMO_PROGRAM },
      'user',
      'any', // whirlpool
      'mint',
      'mint',
      'tokenA',
      'any', // vault A
      'tokenB',
      'any', // vault B
      'any',
      'any',
      'any', // tick arrays
      'any', // oracle
    ],
    programs: [ORCA_WHIRLPOOL],
    tail: null,
    variant: 47,
  },
  {
    // ByrealDynamicV3, recorded USDC→SOL (shared) step 2 and the 10:30 SOL→USDC order step 1
    fixed: [
      'program',
      'user',
      'any', // config
      'any', // pool
      'in',
      'out',
      'any',
      'any', // vaults
      'any', // observation
      'tokenProgram',
      { const: TOKEN_2022_PROGRAM },
      { const: MEMO_PROGRAM },
      'mint',
      'mint',
    ],
    programs: [BYREAL_CLMM],
    tail: TAIL, // bitmap extension + tick arrays
    variant: 156,
  },
  {
    // ObsidianV2, recorded USDC→SOL (shared) step 3
    fixed: [
      'program',
      'user',
      'any',
      'any',
      'any',
      'in',
      'out',
      'mint',
      'mint',
      'tokenProgram',
      'tokenProgram',
      { const: SYSVAR_INSTRUCTIONS },
      'any',
      'any',
      'any',
      { const: JUPITER_V6_PROGRAM },
    ],
    programs: [OBSIDIAN],
    tail: null,
    variant: 214,
  },
]

// ---------------------------------------------------------------------------------------------------------------
// Account validation

export interface InstructionAccount {
  address: string
  signer: boolean
  writable: boolean
}

export interface RouteContext {
  wallet: string
  inMint: string
  outMint: string
  wantIn: string // the wallet's own input token account
  wantOut: string // the wallet's own output token account
  walletSensitive: ReadonlySet<string> // the wallet and every token account of it the app can derive
  feeMint: string | null // from the order; the fee account must be for this mint
  deriveAta: (owner: string, mint: string) => Promise<string>
}

export interface ValidatedRoute {
  feeAccount: string | null
  feeMint: string | null
}

export async function programAuthority(id: number): Promise<string> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: JUPITER_V6_PROGRAM as Address,
    seeds: [new TextEncoder().encode('authority'), new Uint8Array([id])],
  })
  return pda
}

function expect(cond: boolean, reason: 'ROUTE_ACCOUNTS' | 'ADAPTER' | 'WALLET_EXPOSURE' | 'FEE', detail: string) {
  if (!cond) verifyFail(reason, detail)
}

export async function validateRouteAccounts(
  route: DecodedRoute,
  accounts: readonly InstructionAccount[],
  ctx: RouteContext,
): Promise<ValidatedRoute> {
  const shared = route.kind === 'shared_accounts_route_v2'
  const at = (i: number): InstructionAccount => {
    const a = accounts[i]
    if (!a) return verifyFail('ROUTE_ACCOUNTS', 'swap instruction has too few accounts')
    return a
  }
  const sensitive = ctx.walletSensitive
  // positions where the wallet or its token accounts are allowed; every other position is checked against `sensitive`
  const allowedSensitive = new Set<number>()

  // 1. Named accounts.
  let authority: string | null = null
  let named: number
  if (!shared) {
    named = 10
    expect(at(0).address === ctx.wallet && at(0).signer, 'ROUTE_ACCOUNTS', 'signer role is not the wallet')
    expect(at(1).address === ctx.wantIn && at(1).writable, 'ROUTE_ACCOUNTS', 'source is not the wallet’s input account')
    expect(at(2).address === ctx.wantOut && at(2).writable, 'ROUTE_ACCOUNTS', 'destination is not the wallet’s account')
    expect(at(3).address === ctx.inMint && at(4).address === ctx.outMint, 'ROUTE_ACCOUNTS', 'route mints differ')
    expect(at(5).address === TOKEN_PROGRAM && at(6).address === TOKEN_PROGRAM, 'ROUTE_ACCOUNTS', 'token program')
    const override = at(7)
    expect(
      override.address === JUPITER_V6_PROGRAM || (override.address === ctx.wantOut && override.writable),
      'ROUTE_ACCOUNTS',
      'destination override is not the wallet’s own account',
    )
    expect(at(8).address === JUPITER_EVENT_AUTHORITY, 'ROUTE_ACCOUNTS', 'event authority')
    expect(at(9).address === JUPITER_V6_PROGRAM, 'ROUTE_ACCOUNTS', 'program account')
    for (const i of [0, 1, 2, 7]) allowedSensitive.add(i)
  } else {
    named = 12
    authority = await programAuthority(route.id!)
    expect(at(0).address === authority, 'ROUTE_ACCOUNTS', 'program authority is not Jupiter’s')
    expect(at(1).address === ctx.wallet && at(1).signer, 'ROUTE_ACCOUNTS', 'signer role is not the wallet')
    expect(at(2).address === ctx.wantIn && at(2).writable, 'ROUTE_ACCOUNTS', 'source is not the wallet’s input account')
    const progIn = await ctx.deriveAta(authority, ctx.inMint)
    const progOut = await ctx.deriveAta(authority, ctx.outMint)
    expect(at(3).address === progIn && at(3).writable, 'ROUTE_ACCOUNTS', 'program source account')
    expect(at(4).address === progOut && at(4).writable, 'ROUTE_ACCOUNTS', 'program destination account')
    expect(at(5).address === ctx.wantOut && at(5).writable, 'ROUTE_ACCOUNTS', 'destination is not the wallet’s account')
    expect(at(6).address === ctx.inMint && at(7).address === ctx.outMint, 'ROUTE_ACCOUNTS', 'route mints differ')
    expect(at(8).address === TOKEN_PROGRAM && at(9).address === TOKEN_PROGRAM, 'ROUTE_ACCOUNTS', 'token program')
    expect(
      at(10).address === JUPITER_EVENT_AUTHORITY || (route.id! < 16 && at(10).address === authority),
      'ROUTE_ACCOUNTS',
      'event authority',
    )
    expect(at(11).address === JUPITER_V6_PROGRAM, 'ROUTE_ACCOUNTS', 'program account')
    for (const i of [1, 2, 5]) allowedSensitive.add(i)
  }
  for (let i = 0; i < named; i++) {
    if (!allowedSensitive.has(i)) expect(!sensitive.has(at(i).address), 'WALLET_EXPOSURE', 'wallet in a named role')
  }

  // 2. Platform-fee account (first remaining account).
  let cursor = named
  const feeAcct = at(cursor)
  let feeAccount: string | null = null
  if (route.platformFeeBps > 0) {
    expect(route.platformFeeBps <= MAX_PLATFORM_FEE_BPS, 'FEE', 'platform fee above the cap')
    const feeMint = ctx.feeMint
    expect(feeMint === ctx.inMint || feeMint === ctx.outMint, 'FEE', 'fee mint is not one of the swap’s tokens')
    const recipient = await ctx.deriveAta(shared ? authority! : JUPITER_FEE_OWNER, feeMint!)
    expect(feeAcct.address === recipient && feeAcct.writable, 'FEE', 'platform fee recipient is not verified')
    feeAccount = recipient
  } else {
    expect(feeAcct.address === JUPITER_V6_PROGRAM, 'FEE', 'fee account without a fee')
  }
  cursor++

  // 3. One segment per route step, each matched to an audited adapter schema.
  const stepRoles: { pos: number; role: Role; schema: AdapterSchema; aToB: boolean | null }[] = []
  for (const step of route.steps) {
    const program = at(cursor).address
    const schema = ADAPTER_SCHEMAS.find((s) => s.variant === step.variant && s.programs.includes(program))
    if (!schema) return verifyFail('ADAPTER', `no audited schema for ${step.name} with this program`)
    schema.fixed.forEach((role, k) => stepRoles.push({ aToB: step.aToB, pos: cursor + k, role, schema }))
    cursor += schema.fixed.length
    if (schema.tail) {
      let n = 0
      while (at(cursor).address !== JUPITER_V6_PROGRAM) {
        stepRoles.push({ aToB: step.aToB, pos: cursor, role: 'any', schema })
        cursor++
        n++
        if (n > schema.tail.max) verifyFail('ADAPTER', 'adapter account list longer than audited')
      }
      if (n < schema.tail.min) verifyFail('ADAPTER', 'adapter account list shorter than audited')
      cursor++ // terminator
    }
  }

  // 4. Optional trailing marker, then the end.
  if (cursor < accounts.length && at(cursor).address === JUPITER_TRAILING_MARKER && !at(cursor).writable) cursor++
  expect(cursor === accounts.length, 'ADAPTER', 'unaccounted accounts after the route')

  // 5. Role checks. In the shared route, Jupiter's program token accounts stand in for the wallet's in every step.
  const mintsSeen = new Set<string>([ctx.inMint, ctx.outMint])
  for (const r of stepRoles) if (r.role === 'mint') mintsSeen.add(at(r.pos).address)
  const programAccounts = new Set<string>()
  if (shared) for (const m of mintsSeen) programAccounts.add(await ctx.deriveAta(authority!, m))

  for (const { pos, role, schema, aToB } of stepRoles) {
    const a = at(pos)
    let r = role
    if (r === 'tokenA') r = aToB ? 'in' : 'out'
    else if (r === 'tokenB') r = aToB ? 'out' : 'in'
    if (typeof r === 'object') {
      expect(a.address === r.const, 'ADAPTER', 'adapter constant account differs')
    } else if (r === 'program') {
      expect(schema.programs.includes(a.address), 'ADAPTER', 'adapter program differs')
    } else if (r === 'tokenProgram') {
      expect(a.address === TOKEN_PROGRAM, 'ADAPTER', 'adapter token program is not legacy SPL Token')
    } else if (r === 'user') {
      expect(a.address === (shared ? authority : ctx.wallet), 'ADAPTER', 'adapter user is not the expected authority')
      if (!shared) allowedSensitive.add(pos)
    } else if (r === 'in' || r === 'out') {
      if (shared) {
        expect(programAccounts.has(a.address) && a.writable, 'ADAPTER', 'step account is not Jupiter’s own')
      } else {
        expect(a.address === (r === 'in' ? ctx.wantIn : ctx.wantOut) && a.writable, 'ADAPTER', 'step account role')
        allowedSensitive.add(pos)
      }
    } else if (r === 'mint') {
      if (!shared) expect(a.address === ctx.inMint || a.address === ctx.outMint, 'ADAPTER', 'step mint differs')
    }
    if (!allowedSensitive.has(pos))
      expect(!sensitive.has(a.address), 'WALLET_EXPOSURE', 'wallet or its token account in an unbounded position')
  }
  // Remaining unchecked positions (fee account, terminators, marker) must not carry wallet accounts either.
  for (let i = named; i < accounts.length; i++) {
    if (!allowedSensitive.has(i))
      expect(!sensitive.has(at(i).address), 'WALLET_EXPOSURE', 'wallet or its token account in an unbounded position')
  }
  return { feeAccount, feeMint: feeAccount ? ctx.feeMint : null }
}
