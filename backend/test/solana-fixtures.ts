// Test-only Solana fixtures: a fake JSON-RPC endpoint and jsonParsed transaction builders. No network, no real wallet address:
// every address here is derived from a label (sha256), so nobody holds a key for it.
import { base58Encode } from "../src/lib/encoding.ts";

export const MEMO_PROGRAM = "MemoSq4gqABAXKQ7Uxv1ovA9pzLn4pyMyT8TBCYDb4p";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const FAKE_RPC_URL = "https://rpc.fixture.invalid";

export async function fixtureAddress(label: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tradefolio-test-fixture:${label}`));
  return base58Encode(new Uint8Array(d));
}
export const txSig = (): string => base58Encode(crypto.getRandomValues(new Uint8Array(64)));

export type Status = "finalized" | "confirmed" | "processed" | null;
export interface Entry { status: Status; tx?: unknown }
export interface RpcControl { fail: null | "throw" | "http" | "rpc-error" | "garbage" }

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** A fake Solana JSON-RPC: answers getSignatureStatuses and getTransaction from `entries`; `control.fail` simulates outages. */
export function fakeRpc(entries: Map<string, Entry>, control: RpcControl = { fail: null }) {
  const calls: { url: string; method: string; params: any[] }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}"));
    calls.push({ url: String(input), method: body.method, params: body.params });
    if (control.fail === "throw") throw new TypeError("network down");
    if (control.fail === "http") return new Response("bad gateway", { status: 502 });
    if (control.fail === "rpc-error") return json({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "node is behind" } });
    if (control.fail === "garbage") return json({ jsonrpc: "2.0", id: body.id, result: { value: "not-an-array" } });
    if (body.method === "getSignatureStatuses") {
      const e = entries.get(body.params[0][0]);
      const value = e && e.status ? { slot: 1, confirmations: e.status === "finalized" ? null : 1, err: null, confirmationStatus: e.status } : null;
      return json({ jsonrpc: "2.0", id: body.id, result: { context: { slot: 1 }, value: [value] } });
    }
    if (body.method === "getTransaction") {
      const e = entries.get(body.params[0]);
      return json({ jsonrpc: "2.0", id: body.id, result: e && e.status === "finalized" ? e.tx ?? null : null });
    }
    return json({ jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "method not found" } });
  }) as typeof fetch;
  return { fn, calls };
}

const key = (pubkey: string, signer = false, writable = false) => ({ pubkey, signer, writable, source: "transaction" });

export const COMPUTE_BUDGET_PROGRAM = "ComputeBudget111111111111111111111111111111";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/**
 * Associated token accounts for USDC, computed independently with @solana/addresses (Anza kit) getProgramDerivedAddress,
 * seeds [owner, token program, mint] under the associated-token program. Owners are fixtureAddress(label).
 */
export const ATA_VECTORS = {
  recipient: { owner: "AvSXUxxzie3SiyBc9gttTwyvBFLaPppXMvCnxVAXeHMJ", ata: "G5LjmpP2k14wgLHUJqG4eapFnAZzCJDHrp7WySfCgfJo" },
  "other-recipient": { owner: "5aF1gAELXzjTtfypj8WzcDFcFNrKQQ68edK8G9MmkQzt", ata: "Ca4ELKX7aiaLNaEn3cfVfNRtmF5PJQ7yty7FL5CRsUSo" },
  payer: { owner: "51nSrfyHjhyWGe3WhWP8UuowW9tn6XBZRHfACiAv8BV1", ata: "7LNnDL812YKm5tFWYrvroqhCtg4su6GkZQy8fTUoiunE" },
} as const;

/** A finalized memo transaction (jsonParsed) signed by `signer`. `extra` adds instructions; `inner` adds inner instructions. */
export function memoTx(o: { sig: string; signer: string; memo: string; blockTime: number; err?: unknown; extra?: unknown[]; before?: unknown[]; inner?: unknown[] }) {
  return {
    slot: 1, blockTime: o.blockTime, version: 0,
    meta: { err: o.err ?? null, fee: 5000, preBalances: [1_000_000_000, 1], postBalances: [999_995_000, 1], preTokenBalances: [], postTokenBalances: [], innerInstructions: o.inner ?? [], logMessages: [] },
    transaction: {
      signatures: [o.sig],
      message: {
        accountKeys: [key(o.signer, true, true), key(MEMO_PROGRAM)],
        instructions: [...(o.before ?? []), { program: "spl-memo", programId: MEMO_PROGRAM, parsed: o.memo, stackHeight: null }, ...(o.extra ?? [])],
        recentBlockhash: "11111111111111111111111111111111",
      },
    },
  };
}

/**
 * A finalized SPL token payment in the T-PD-04 shape: `sourceOwner` (default `payer`) sends `amount` of `mint` into the token account
 * `dstAta` owned by `dstOwner`; `payer` pays the fee; `memos` become memo instructions; `refKeys` are extra read-only account keys
 * (Solana Pay references). `dstPre` is the destination's balance before (it may already hold some).
 */
export function tokenPayTx(o: {
  sig: string; payer: string; sourceOwner?: string; dstAta: string; dstOwner: string; mint: string; amount: bigint; memos?: string[]; refKeys?: string[];
  blockTime: number; err?: unknown; dstPre?: bigint;
}) {
  const owner = o.sourceOwner ?? o.payer;
  const srcAta = `${o.sig.slice(0, 8)}SrcAtaFixture`;
  const keys = [key(o.payer, true, true), key(srcAta, false, true), key(o.dstAta, false, true), ...(o.refKeys ?? []).map((r) => key(r)), key(TOKEN_PROGRAM), key(MEMO_PROGRAM)];
  if (owner !== o.payer) keys.splice(1, 0, key(owner, true, false));
  const idx = (k: string) => keys.findIndex((x) => x.pubkey === k);
  const bal = (accountIndex: number, ownerOf: string, amount: bigint) => ({ accountIndex, mint: o.mint, owner: ownerOf, programId: TOKEN_PROGRAM, uiTokenAmount: { amount: amount.toString(), decimals: 6, uiAmount: null, uiAmountString: "" } });
  const dstPre = o.dstPre ?? 0n;
  return {
    slot: 1, blockTime: o.blockTime, version: 0,
    meta: {
      err: o.err ?? null, fee: 5000,
      preBalances: keys.map(() => 2_000_000), postBalances: keys.map((_, i) => (i === 0 ? 1_995_000 : 2_000_000)),
      // a destination created in this transaction has no pre balance entry
      preTokenBalances: [bal(idx(srcAta), owner, 100_000_000n), ...(dstPre > 0n ? [bal(idx(o.dstAta), o.dstOwner, dstPre)] : [])],
      postTokenBalances: [bal(idx(srcAta), owner, 100_000_000n - o.amount), bal(idx(o.dstAta), o.dstOwner, dstPre + o.amount)],
      innerInstructions: [], logMessages: [],
    },
    transaction: {
      signatures: [o.sig],
      message: {
        accountKeys: keys,
        instructions: [
          {
            program: "spl-token", programId: TOKEN_PROGRAM, stackHeight: null,
            parsed: { type: "transferChecked", info: { source: srcAta, destination: o.dstAta, mint: o.mint, authority: owner, tokenAmount: { amount: o.amount.toString(), decimals: 6 } } },
          },
          ...(o.memos ?? []).map((m) => ({ program: "spl-memo", programId: MEMO_PROGRAM, parsed: m, stackHeight: null })),
        ],
        recentBlockhash: "11111111111111111111111111111111",
      },
    },
  };
}

