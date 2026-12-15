// Test-only Solana fixtures: a fake JSON-RPC endpoint and jsonParsed transaction builders. No network, no real wallet address:
// every address here is derived from a label (sha256), so nobody holds a key for it.
import { base58Encode } from "../src/lib/encoding.ts";

export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const FAKE_RPC_URL = "https://rpc.fixture.invalid";

export async function fixtureAddress(label: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tradefolio-test-fixture:${label}`));
  return base58Encode(new Uint8Array(d));
}
export const txSig = (): string => base58Encode(crypto.getRandomValues(new Uint8Array(64)));

export type Status = "finalized" | "confirmed" | "processed" | null;
/** `statusOver` replaces fields of the getSignatureStatuses entry (undefined values delete the field). */
/** `version1`: getTransaction answers JSON-RPC error -32015 (version 1 is above maxSupportedTransactionVersion 0). */
export interface Entry { status: Status; tx?: unknown; statusOver?: Record<string, unknown>; version1?: boolean }
/** `limited`: the next N calls are rate-limited, as HTTP 429 or as JSON-RPC error -32005 (`limitKind`, default "http"). */
export interface RpcControl { fail: null | "throw" | "http" | "rpc-error" | "garbage" | "redirect"; genesis?: string; limited?: number; limitKind?: "http" | "rpc" }
/** Solana mainnet-beta's genesis hash (public). */
export const MAINNET_GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** A fake Solana JSON-RPC: answers getSignatureStatuses and getTransaction from `entries`; `control.fail` simulates outages. */
export function fakeRpc(entries: Map<string, Entry>, control: RpcControl = { fail: null }) {
  const calls: { url: string; method: string; params: any[]; redirect?: string }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}"));
    calls.push({ url: String(input), method: body.method, params: body.params, redirect: init?.redirect });
    if (control.fail === "redirect") return new Response(null, { status: 307, headers: { location: "https://elsewhere.rpc.invalid/" } });
    if (control.limited && control.limited > 0) {
      control.limited -= 1;
      return control.limitKind === "rpc"
        ? json({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "Too many requests for a specific RPC call" } })
        : new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, error: { code: 429, message: "Too many requests" } }), { status: 429, headers: { "content-type": "application/json" } });
    }
    if (control.fail === "throw") throw new TypeError("network down");
    if (control.fail === "http") return new Response("bad gateway", { status: 502 });
    if (control.fail === "rpc-error") return json({ jsonrpc: "2.0", id: body.id, error: { code: -32005, message: "node is behind" } });
    if (control.fail === "garbage") return json({ jsonrpc: "2.0", id: body.id, result: { value: "not-an-array" } });
    if (body.method === "getGenesisHash") return json({ jsonrpc: "2.0", id: body.id, result: control.genesis ?? MAINNET_GENESIS });
    if (body.method === "getSignatureStatuses") {
      const e = entries.get(body.params[0][0]);
      let value: Record<string, unknown> | null = e && e.status
        ? { slot: (e.tx as any)?.slot ?? 1, confirmations: e.status === "finalized" ? null : 1, err: (e.tx as any)?.meta?.err ?? null, confirmationStatus: e.status }
        : null;
      if (value && e?.statusOver) {
        value = { ...value, ...e.statusOver };
        for (const [k, v] of Object.entries(e.statusOver)) if (v === undefined) delete value[k];
      }
      return json({ jsonrpc: "2.0", id: body.id, result: { context: { slot: 1 }, value: [value] } });
    }
    if (body.method === "getTransaction") {
      const e = entries.get(body.params[0]);
      if (e?.version1 && e.status === "finalized") {
        return json({ jsonrpc: "2.0", id: body.id, error: { code: -32015, message: "Transaction version (1) is not supported by the requesting client. Please try the request again with the following configuration parameter: \"maxSupportedTransactionVersion\": 1" } });
      }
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
  recipient: { owner: "AvSXUxxzie3SiyBc9gttTwyvBFLaPppXMvCnxVAXeHMJ", ata: "Eob1uFMMxU3xfK3Vm7pPsenS7cdmXN14xv5S3juN1q1Y" },
  "other-recipient": { owner: "5aF1gAELXzjTtfypj8WzcDFcFNrKQQ68edK8G9MmkQzt", ata: "7DsraS5dKB8o4MTrKJfcPFvLr1LdF1vRzrQfKUHRxh1U" },
  payer: { owner: "51nSrfyHjhyWGe3WhWP8UuowW9tn6XBZRHfACiAv8BV1", ata: "A9z56JKCeHDwx8Hthee6BcbEcEjyed32UXfFw7Cy53E" },
} as const;

/** A finalized memo transaction (jsonParsed) signed by `signer`. `extra` adds instructions; `inner` adds inner instructions. */
/** Lighthouse (github.com/jac0xb/lighthouse, "Addresses": the same id on devnet and mainnet-beta); Phantom may add its assertions. */
export const LIGHTHOUSE_PROGRAM = "L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95";
/** Instructions as Phantom may add them (unparsed by jsonParsed): two ComputeBudget settings and a Lighthouse assertion. */
export const computeUnitLimit = { programId: COMPUTE_BUDGET_PROGRAM, accounts: [], data: "JC3gyu", stackHeight: null };
export const computeUnitPrice = { programId: COMPUTE_BUDGET_PROGRAM, accounts: [], data: "3DdGGhkhJbjm", stackHeight: null };
export const lighthouseAssert = (account: string) => ({ programId: LIGHTHOUSE_PROGRAM, accounts: [account], data: "4UW4Fk3oS5ma", stackHeight: null });

/** `keys` adds account keys after the signer and the memo program; `meta` overrides fields of the meta (lamports, token balances). */
export function memoTx(o: { sig: string; signer: string; memo: string; blockTime: number; err?: unknown; extra?: unknown[]; before?: unknown[]; inner?: unknown[]; keys?: string[]; meta?: Record<string, unknown> }) {
  const extraKeys = (o.keys ?? []).map((k) => key(k, false, false));
  return {
    slot: 1, blockTime: o.blockTime, version: 0,
    meta: {
      err: o.err ?? null, fee: 5000, preBalances: [1_000_000_000, 1, ...extraKeys.map(() => 2_039_280)], postBalances: [999_995_000, 1, ...extraKeys.map(() => 2_039_280)],
      preTokenBalances: [], postTokenBalances: [], innerInstructions: o.inner ?? [], logMessages: [], ...o.meta,
    },
    transaction: {
      signatures: [o.sig],
      message: {
        accountKeys: [key(o.signer, true, true), key(MEMO_PROGRAM), ...extraKeys],
        instructions: [...(o.before ?? []), { program: "spl-memo", programId: MEMO_PROGRAM, parsed: o.memo, stackHeight: null }, ...(o.extra ?? [])],
        recentBlockhash: "11111111111111111111111111111111",
      },
    },
  };
}

/**
 * A finalized SPL token payment in the T-PD-04 shape: `sourceOwner` (default `payer`) sends `amount` of `mint` into the token account
 * `dstAta` owned by `dstOwner`; `payer` pays the fee; `memos` become memo instructions; `refKeys` are extra read-only account keys
 * (Solana Pay references). `dstPre` is the destination's balance before (it may already hold some); with none, the transaction creates
 * the destination with an idempotent ATA create (as T-PD-04 builds it) unless `create: false`.
 * T-PD-05 variants: `kind` (transfer or transferChecked), `tokenProgram` (Token-2022), `decimals`, `twice` (a second top-level transfer
 * into the destination), `cpi` (the transfer only as an inner instruction of some program), `unrelated` (another account's balance
 * moves), `authority` (overrides the transfer's authority), `dropBalances` (omit balance records), `dupBalance` (a duplicate entry).
 */
export const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export function tokenPayTx(o: {
  sig: string; payer: string; sourceOwner?: string; dstAta: string; dstOwner: string; mint: string; amount: bigint; memos?: string[]; refKeys?: string[];
  blockTime: number; err?: unknown; dstPre?: bigint; create?: boolean; kind?: "transfer" | "transferChecked"; tokenProgram?: string; decimals?: number;
  twice?: boolean; cpi?: boolean; unrelated?: boolean; authority?: string; dropBalances?: "dstPost" | "srcPre"; dupBalance?: boolean;
  before?: unknown[]; after?: unknown[];
}) {
  const owner = o.sourceOwner ?? o.payer;
  const program = o.tokenProgram ?? TOKEN_PROGRAM;
  const decimals = o.decimals ?? 6;
  const srcAta = `${o.sig.slice(0, 8)}SrcAtaFixture`;
  const keys = [key(o.payer, true, true), key(srcAta, false, true), key(o.dstAta, false, true), ...(o.refKeys ?? []).map((r) => key(r)), key(program), key(MEMO_PROGRAM), key(ATA_PROGRAM), key("UnrelatedTokenAccountFixture", false, true)];
  if (owner !== o.payer) keys.splice(1, 0, key(owner, true, false));
  const idx = (k: string) => keys.findIndex((x) => x.pubkey === k);
  const bal = (accountIndex: number, ownerOf: string, amount: bigint) => ({ accountIndex, mint: o.mint, owner: ownerOf, programId: program, uiTokenAmount: { amount: amount.toString(), decimals, uiAmount: null, uiAmountString: "" } });
  const dstPre = o.dstPre ?? 0n;
  const created = dstPre === 0n && o.create !== false;
  const credit = o.amount * (o.twice ? 2n : 1n);
  const kind = o.kind ?? "transferChecked";
  const info = kind === "transferChecked"
    ? { source: srcAta, destination: o.dstAta, mint: o.mint, authority: o.authority ?? owner, tokenAmount: { amount: o.amount.toString(), decimals } }
    : { source: srcAta, destination: o.dstAta, authority: o.authority ?? owner, amount: o.amount.toString() };
  const transfer = { program: "spl-token", programId: program, stackHeight: null, parsed: { type: kind, info } };
  const unrelatedPre = o.unrelated ? [{ ...bal(idx("UnrelatedTokenAccountFixture"), "SomeoneElseFixture", 5_000_000n) }] : [];
  const unrelatedPost = o.unrelated ? [{ ...bal(idx("UnrelatedTokenAccountFixture"), "SomeoneElseFixture", 1_000_000n) }] : [];
  const pre = [...(o.dropBalances === "srcPre" ? [] : [bal(idx(srcAta), owner, 100_000_000n)]), ...(dstPre > 0n ? [bal(idx(o.dstAta), o.dstOwner, dstPre)] : []), ...unrelatedPre];
  const post = [bal(idx(srcAta), owner, 100_000_000n - credit), ...(o.dropBalances === "dstPost" ? [] : [bal(idx(o.dstAta), o.dstOwner, dstPre + credit)]), ...unrelatedPost];
  if (o.dupBalance) post.push(bal(idx(o.dstAta), o.dstOwner, dstPre + credit));
  const createIx = {
    program: "spl-associated-token-account", programId: ATA_PROGRAM, stackHeight: null,
    parsed: { type: "createIdempotent", info: { source: o.payer, account: o.dstAta, wallet: o.dstOwner, mint: o.mint, systemProgram: SYSTEM_PROGRAM, tokenProgram: program } },
  };
  const proxy = { programId: "SomeProxyProgramFixture111111111111111111111", accounts: [], data: "", stackHeight: null };
  return {
    slot: 1, blockTime: o.blockTime, version: 0,
    meta: {
      err: o.err ?? null, fee: 5000,
      preBalances: keys.map(() => 2_000_000), postBalances: keys.map((_, i) => (i === 0 ? 1_995_000 : 2_000_000)),
      preTokenBalances: pre,
      postTokenBalances: post,
      innerInstructions: o.cpi ? [{ index: created ? 1 : 0, instructions: [{ ...transfer, stackHeight: 2 }] }] : [], logMessages: [],
    },
    transaction: {
      signatures: [o.sig],
      message: {
        accountKeys: keys,
        instructions: [
          ...(o.before ?? []),
          ...(created ? [createIx] : []),
          ...(o.cpi ? [proxy] : o.twice ? [transfer, transfer] : [transfer]),
          ...(o.memos ?? []).map((m) => ({ program: "spl-memo", programId: MEMO_PROGRAM, parsed: m, stackHeight: null })),
          ...(o.after ?? []),
        ],
        recentBlockhash: "11111111111111111111111111111111",
      },
    },
  };
}


/** Rent-exempt minimum of a 165-byte token account (lamports). */
export const TOKEN_ACCOUNT_RENT = 2_039_280;

/**
 * T-PD-13: a kill-switch restart in the T-PD-13 shape. In order: ATA createIdempotent for the recipient's USDC account,
 * a classic Token transferChecked of `amount` (default the 5 USDC fee) from the wallet's USDC account, then the commitment memo.
 * `created`: the recipient account did not exist and this transaction created it (its rent paid by the wallet, the fee payer).
 * Tests mutate the returned object for the refusal cases.
 */
export function restartFeeTx(o: {
  sig: string; signer: string; memo: string; blockTime: number; feeAta: string; feeOwner: string; amount?: bigint; created?: boolean;
  before?: unknown[]; after?: unknown[];
}) {
  const amount = o.amount ?? 5_000_000n;
  const srcAta = `${o.sig.slice(0, 8)}WalletUsdcFixture`;
  const keys = [key(o.signer, true, true), key(srcAta, false, true), key(o.feeAta, false, true), key(o.feeOwner), key(USDC_MINT), key(MEMO_PROGRAM), key(TOKEN_PROGRAM), key(ATA_PROGRAM), key(SYSTEM_PROGRAM)];
  const rent = o.created ? TOKEN_ACCOUNT_RENT : 0;
  const bal = (accountIndex: number, owner: string, a: bigint) => ({ accountIndex, mint: USDC_MINT, owner, programId: TOKEN_PROGRAM, uiTokenAmount: { amount: a.toString(), decimals: 6, uiAmount: null, uiAmountString: "" } });
  const dstPre = 7_000_000n;
  const create = {
    program: "spl-associated-token-account", programId: ATA_PROGRAM, stackHeight: null,
    parsed: { type: "createIdempotent", info: { source: o.signer, account: o.feeAta, wallet: o.feeOwner, mint: USDC_MINT, systemProgram: SYSTEM_PROGRAM, tokenProgram: TOKEN_PROGRAM } },
  };
  const transfer = {
    program: "spl-token", programId: TOKEN_PROGRAM, stackHeight: null,
    parsed: { type: "transferChecked", info: { source: srcAta, destination: o.feeAta, mint: USDC_MINT, authority: o.signer, tokenAmount: { amount: amount.toString(), decimals: 6, uiAmount: null, uiAmountString: "" } } },
  };
  const memo = { program: "spl-memo", programId: MEMO_PROGRAM, parsed: o.memo, stackHeight: null };
  const before = o.before ?? [];
  const createIndex = before.length;
  return {
    slot: 1, blockTime: o.blockTime, version: 0,
    meta: {
      err: null, fee: 5000,
      preBalances: keys.map((_, i) => (i === 0 ? 1_000_000_000 : i === 2 ? (o.created ? 0 : TOKEN_ACCOUNT_RENT) : i === 1 ? TOKEN_ACCOUNT_RENT : 1)),
      postBalances: keys.map((_, i) => (i === 0 ? 1_000_000_000 - 5000 - rent : i === 2 ? TOKEN_ACCOUNT_RENT : i === 1 ? TOKEN_ACCOUNT_RENT : 1)),
      preTokenBalances: [bal(1, o.signer, 100_000_000n), ...(o.created ? [] : [bal(2, o.feeOwner, dstPre)])],
      postTokenBalances: [bal(1, o.signer, 100_000_000n - amount), bal(2, o.feeOwner, (o.created ? 0n : dstPre) + amount)],
      innerInstructions: o.created ? [{ index: createIndex, instructions: [
        { program: "system", programId: SYSTEM_PROGRAM, stackHeight: 2, parsed: { type: "createAccount", info: { source: o.signer, newAccount: o.feeAta, lamports: TOKEN_ACCOUNT_RENT, space: 165, owner: TOKEN_PROGRAM } } },
        { program: "spl-token", programId: TOKEN_PROGRAM, stackHeight: 2, parsed: { type: "initializeAccount3", info: { account: o.feeAta, mint: USDC_MINT, owner: o.feeOwner } } },
      ] }] : [],
      logMessages: [],
    },
    transaction: { signatures: [o.sig], message: { accountKeys: keys, instructions: [...before, create, transfer, memo, ...(o.after ?? [])], recentBlockhash: "11111111111111111111111111111111" } },
  };
}
