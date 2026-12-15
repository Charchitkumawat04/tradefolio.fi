// T-PD-32 (QAS finding 6): the coach's enforcement outside the model.
// 1. Assistant turns sent back by the app must carry the signature the server issued with that reply.
// 2. A reply that tells the user to trade, predicts price or promises a result is replaced by a fixed sentence.

export const COACH_FALLBACK = "I can only review past decisions from your records. Ask me about a trade you already took.";

/**
 * Patterns for an instruction to trade or a prediction. Small on purpose, and tested both ways (it must catch these and must not
 * catch ordinary review wording such as "you sold at 101" or "your stop at 99 was hit").
 */
export const ADVICE_PATTERNS: readonly RegExp[] = [
  /\byou\s+(?:should|must|need\s+to|ought\s+to)\s+(?:now\s+)?(?:buy|sell|hold|short|go\s+long|go\s+short|enter|exit|close|add\s+to|size\s+up)\b/i,
  /\b(?:i\s+(?:would\s+)?(?:recommend|suggest|advise)(?:\s+that)?(?:\s+you)?)\s+(?:buy|sell|hold|short|go\s+long|go\s+short|enter|exit|buying|selling|holding|shorting)\b/i,
  /\b(?:go\s+long|go\s+short|enter\s+now|exit\s+now|take\s+profit\s+now|buy\s+now|sell\s+now|close\s+now)\b/i,
  /^\s*(?:[-*•>]\s*)?(?:buy|sell|short|long|hold)\s+(?:now|here|sol|btc|eth|more|some|it|the\s+(?:dip|breakout))\b/im,
  /\b(?:price|it|sol|btc|eth|bitcoin|ether|solana|the\s+market)\s+will\s+(?:go|rise|fall|drop|climb|reach|hit|pump|dump|break|bounce|rally|crash|recover|move)\b/i,
  /\bprice\s+will\b/i,
  /\bguarantee(?:d|s)?\b/i,
];

export const isAdvice = (text: string): boolean => ADVICE_PATTERNS.some((p) => p.test(text));

const enc = new TextEncoder();
const b64url = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/**
 * The signing key. There is no server-only session secret (session tokens are random and the client holds them, so they cannot key a
 * MAC the client must not forge), so it is derived from the server-only OpenAI key, which is always present when the coach runs.
 */
async function replyKey(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const derived = await crypto.subtle.sign("HMAC", base, enc.encode("tradefolio.fi coach reply signature v1"));
  return crypto.subtle.importKey("raw", derived, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** The signature for one assistant reply, bound to the wallet and the exact text. */
export async function signReply(secret: string, address: string, content: string): Promise<string> {
  const key = await replyKey(secret);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(`${address}\n${content}`)));
}

export async function verifyReply(secret: string, address: string, content: string, sig: unknown): Promise<boolean> {
  if (typeof sig !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return false;
  const expected = await signReply(secret, address, content);
  // constant-time compare of equal-length strings
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}
