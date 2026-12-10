# Recorded Jupiter Swap V2 responses (T-A5-03)

Real, unmodified responses from `https://api.jup.ag/swap/v2` (keyless), recorded on **2026-12-10 UTC** with `curl`.
No funds can move from any of these calls:

- `/order` calls use tiny amounts (0.001 SOL = `1000000` lamports, or 0.1 USDC = `100000`) and a **public, funded
  mainnet address as `taker`** (`H8sMJSCQ…` for the transaction fixtures). Nobody here holds its key, so the unsigned
  transactions in these files can never be signed or landed. The taker is a public on-chain address, not the founder's.
- The two `/execute` calls send an **unsigned** transaction (and, for the second, a request id that does not exist).
  Jupiter rejects both; nothing can land without the wallet's signature.

The base64 `transaction` values are recorded as returned (they embed a blockhash that has long since expired).
Tests mutate decoded copies of them to build the failure cases; those mutated cases are synthetic and are built in
the test files, not stored here.

| File                                 | Request                                                           | Recorded (UTC) | HTTP |
| ------------------------------------ | ----------------------------------------------------------------- | -------------- | ---- |
| `raw_order_sol_usdc_metis.json`      | SOL→USDC, 1000000, `excludeRouters=jupiterz,dflow,okx`            | 09:52:26       | 200  |
| `raw_order_usdc_sol_metis.json`      | USDC→SOL, 100000, same                                            | 09:52:26       | 200  |
| `raw_order_sol_usdc.json`            | SOL→USDC, 1000000, no router exclusion (router came back `dflow`) | 09:51:40       | 200  |
| `raw_order_usdc_sol.json`            | USDC→SOL, 100000, no exclusion (`dflow`)                          | 09:51:41       | 200  |
| `raw_order_sol_usdc_slip50.json`     | SOL→USDC, `slippageBps=50`, no exclusion                          | 09:51:42       | 200  |
| `raw_order_quote_only.json`          | SOL→USDC, no `taker` (quote only, `transaction: null`)            | 09:51:41       | 200  |
| `raw_order_no_funds.json`            | SOL→USDC, taker with no SOL: `transaction: ""`, `errorCode: 1`    | 09:51:42       | 200  |
| `raw_order_bad_taker.json`           | taker = Jupiter's own gas wallet: `{"error":"Invalid taker"}`     | 09:51:42       | 400  |
| `raw_order_bad_amount.json`          | `amount=0`: `{"error":"Invalid amount"}`                          | 09:51:42       | 400  |
| `raw_execute_unsigned_unsigned.json` | `/execute`, unsigned tx, real requestId: code `-1003`             | 10:01:44       | 400  |
| `raw_execute_unsigned_badid.json`    | `/execute`, unknown requestId: code `-1`                          | 10:01:44       | 400  |

Not recorded (would need a real signature and a real swap, which agents never perform): a **successful** `/execute`
response. Its test shape is taken from Jupiter's documentation (`status`, `signature`, `code`, `totalInputAmount`,
`totalOutputAmount`) and is labelled "documented shape, not recorded" in the tests.
