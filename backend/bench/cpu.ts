// T-PD-05 addendum: CPU cost of the new request paths, against the Workers free plan's ~10 ms CPU per request.
// Run from backend/ (esbuild resolves the engine package's imports):
//   npx esbuild bench/cpu.ts --bundle --platform=node --format=esm --outfile=/tmp/cpu.mjs && node /tmp/cpu.mjs
// Nothing reaches a network: every RPC answer is a stub.
// Each path runs 200 times after 20 warm-up runs. Times are wall-clock per run with no I/O wait (stubs answer at once), so they
// are an upper bound on CPU. D1 queries and session checks are not included: D1 is I/O, and the session check predates T-PD-03.
import { checkMemoTx } from "../src/paper/capital.ts";
import { attributePayment, namedReferences } from "../src/pay/subscription.ts";
import { associatedTokenAddress, finalizedTransaction, onCurve, type Rpc } from "../src/lib/solana.ts";
import { ATA_VECTORS, fixtureAddress, MAINNET_GENESIS, memoTx, tokenPayTx, txSig, USDC_MINT } from "../test/solana-fixtures.ts";

const RUNS = 200;
const WARMUP = 20;

async function measure(name: string, fn: () => Promise<unknown> | unknown) {
  for (let i = 0; i < WARMUP; i++) await fn();
  const t: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const s = performance.now();
    await fn();
    t.push(performance.now() - s);
  }
  t.sort((a, b) => a - b);
  const median = (t[RUNS / 2 - 1]! + t[RUNS / 2]!) / 2;
  console.log(`${name.padEnd(48)} median ${median.toFixed(3)} ms   worst ${t[RUNS - 1]!.toFixed(3)} ms`);
}

/** An RPC whose answers are fixed: the status, then the transaction. */
function stubRpc(raw: Record<string, unknown>): Rpc {
  const fetchFn = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const result = body.method === "getGenesisHash" ? MAINNET_GENESIS
      : body.method === "getSignatureStatuses" ? { context: { slot: 1 }, value: [{ slot: raw.slot ?? 1, confirmations: null, err: null, confirmationStatus: "finalized" }] }
      : raw;
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { url: "https://bench.rpc.invalid", fetch: fetchFn };
}

const REC = ATA_VECTORS.recipient;
const wallet = await fixtureAddress("bench-wallet");
const now = 1_800_000_000;

await measure("ATA derivation (recipient, USDC)", () => associatedTokenAddress(REC.owner, USDC_MINT));
const point = new Uint8Array(32).fill(7);
await measure("on-curve test (one 32-byte candidate)", () => onCurve(point));

const message = "tradefolio.fi paper capital\nWallet: bench\nJourney: 1\nAmount: 2,500.00 USD\nNonce: bench";
const cSig = txSig();
const cRpc = stubRpc(memoTx({ sig: cSig, signer: wallet, memo: message, blockTime: now - 10 }) as Record<string, unknown>);
await measure("commit verification (RPC stubbed)", async () => {
  const found = await finalizedTransaction(cRpc, cSig, now);
  if (found.kind !== "ok") throw new Error("stub");
  checkMemoTx(found.tx, wallet, message, now - 60);
});

const pSig = txSig();
const pRpc = stubRpc(tokenPayTx({ sig: pSig, payer: wallet, dstAta: REC.ata, dstOwner: REC.owner, mint: USDC_MINT, amount: 12_000_000n, memos: ["tradefolio.fi:bench"], blockTime: now - 20 }) as Record<string, unknown>);
await measure("subscription verify (RPC stubbed)", async () => {
  const recipientAta = await associatedTokenAddress(REC.owner, USDC_MINT); // as payConfig does on each request
  const found = await finalizedTransaction(pRpc, pSig, now);
  if (found.kind !== "ok") throw new Error("stub");
  namedReferences(found.tx);
  attributePayment(found.tx, { mint: USDC_MINT, decimals: 6, amount: 12_000_000n, recipient: REC.owner, recipientAta, symbol: "USDC" }, wallet);
});
