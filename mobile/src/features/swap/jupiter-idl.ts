// Jupiter v6 ABI subset the app decodes (T-A5-05, SW-01). Source of truth: the published on-chain Anchor IDL read from
// IDL account C88XWfp26heEmDkmfSzeXP7Fd7GQJ2j9dDTUsyiZbUTa (owner JUP6…), inflated SHA-256
// 8dfae21e0ccafac0be0b04c499ff07727149c8dcbd636701edbee1cc251acc39 (same hash as docs/security/SWAP_REVIEW.md).
// A copy is in __fixtures__/jupiter_v6_idl.json; jupiter-idl.test.ts checks every constant below against it, so a
// change here that does not match the pinned IDL fails the tests. Pure data; no React imports.

export const JUPITER_IDL_SHA256 = '8dfae21e0ccafac0be0b04c499ff07727149c8dcbd636701edbee1cc251acc39'

export const JUPITER_V6_PROGRAM = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'
// `event_authority` fixed address in both instructions (= PDA("__event_authority") of the Jupiter program).
export const JUPITER_EVENT_AUTHORITY = 'D8cy77BBepLMngZx6ZukaTff5hCt1HrWyKk3Hnd9oitf'

export const DISC_ROUTE_V2 = 'bb64facc31c4af14'
export const DISC_SHARED_ROUTE_V2 = 'd19853937cfed8e9'

// Account order of each instruction, exactly as in the IDL (zero-based positions).
export const ROUTE_V2_ACCOUNTS = [
  'user_transfer_authority', // signer
  'user_source_token_account', // writable
  'user_destination_token_account', // writable
  'source_mint',
  'destination_mint',
  'source_token_program',
  'destination_token_program',
  'destination_token_account', // writable, optional (None = the Jupiter program id)
  'event_authority',
  'program',
] as const

export const SHARED_ROUTE_V2_ACCOUNTS = [
  'program_authority',
  'user_transfer_authority', // signer
  'source_token_account', // writable
  'program_source_token_account', // writable
  'program_destination_token_account', // writable
  'destination_token_account', // writable
  'source_mint',
  'destination_mint',
  'source_token_program',
  'destination_token_program',
  'event_authority', // may be program_authority instead when id < 16 (IDL docs)
  'program',
] as const

// Args after the discriminator (and after `id: u8` for the shared variant), Borsh little-endian:
// in_amount u64, quoted_out_amount u64, slippage_bps u16, platform_fee_bps u16, positive_slippage_bps u16,
// route_plan Vec<RoutePlanStepV2 { swap: Swap, bps: u16, input_index: u8, output_index: u8 }>.
export const ROUTE_ARGS = [
  'in_amount',
  'quoted_out_amount',
  'slippage_bps',
  'platform_fee_bps',
  'positive_slippage_bps',
  'route_plan',
] as const

// `Swap` enum variants the app can decode, by their IDL index. Only these are accepted; every other variant (there are
// 229) fails closed, because its field layout is not decoded and its adapter has not been audited.
// Field encodings: 'bool' = 1 byte (0|1); 'remaining_accounts_info' = Vec<{accounts_type u8, length u8}>;
// 'option_remaining_accounts_info' = Option<that>.
export type SwapField = 'bool' | 'remaining_accounts_info' | 'option_remaining_accounts_info'

export const AUDITED_SWAP_VARIANTS: Readonly<Record<number, { name: string; fields: readonly SwapField[] }>> = {
  26: { fields: [], name: 'RaydiumClmm' },
  47: { fields: ['bool', 'option_remaining_accounts_info'], name: 'WhirlpoolSwapV2' }, // a_to_b, remaining_accounts_info
  156: { fields: [], name: 'ByrealDynamicV3' },
  210: { fields: ['remaining_accounts_info'], name: 'MeteoraDlmmPro' },
  214: { fields: [], name: 'ObsidianV2' },
}
