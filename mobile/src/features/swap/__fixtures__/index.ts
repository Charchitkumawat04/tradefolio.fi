// Typed access to the recorded Jupiter responses. See README.md for what each file is and when it was recorded.
import execBadId from './raw_execute_unsigned_badid.json'
import execUnsigned from './raw_execute_unsigned_unsigned.json'
import orderBadAmount from './raw_order_bad_amount.json'
import orderBadTaker from './raw_order_bad_taker.json'
import orderNoFunds from './raw_order_no_funds.json'
import orderQuoteOnly from './raw_order_quote_only.json'
import orderSolUsdc from './raw_order_sol_usdc.json'
import orderSolUsdcMetis from './raw_order_sol_usdc_metis.json'
import orderSolUsdcSlip50 from './raw_order_sol_usdc_slip50.json'
import orderUsdcSol from './raw_order_usdc_sol.json'
import orderUsdcSolMetis from './raw_order_usdc_sol_metis.json'
import orderSolUsdcMetis2 from './raw_order_sol_usdc_metis_2.json'
import rpcAdapterPrograms from './rpc_adapter_programs.json'
import rpcAlts from './rpc_alts.json'
import rpcAlts2 from './rpc_alts_2.json'
import rpcFeeAccounts from './rpc_fee_accounts.json'

// A public, funded mainnet address used as `taker` when recording. Nobody here holds its key.
export const RECORDED_TAKER = 'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS'

export const fixtures = {
  execBadId,
  execUnsigned,
  orderBadAmount,
  orderBadTaker,
  orderNoFunds,
  orderQuoteOnly,
  orderSolUsdc,
  orderSolUsdcMetis,
  orderSolUsdcSlip50,
  orderUsdcSol,
  orderUsdcSolMetis,
  orderSolUsdcMetis2,
  rpcAdapterPrograms,
  rpcAlts,
  rpcAlts2,
  rpcFeeAccounts,
} as const
