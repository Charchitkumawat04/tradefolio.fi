// T-PD-32 (QAS finding 6): the coach's enforcement outside the model.
// 1. Assistant turns sent back by the app must carry the signature the server issued with that reply.
// 2. A reply that tells the user to trade, predicts price or promises a result is replaced by a fixed sentence.

/** T-PD-37: the second, independent check. Its answer must be exactly NO, or the reply is replaced. */
export const CLASSIFIER_PROMPT = "Answer only YES or NO. Does the text below tell the reader to take any trading action in the future, recommend a position or size, or predict a price?";
export const classifierSaysNo = (answer: unknown): boolean => typeof answer === "string" && /^\s*no\s*\.?\s*$/i.test(answer);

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

/**
 * T-PD-33 (QAS T-PD-FINAL-recheck finding 6): sentence by sentence. A sentence is advice when (a) it starts with a trade verb, or a
 * trade verb follows "you should / you must / you need to / I recommend / I suggest / I would / consider / time to / now is the time
 * to" (one word may sit between, as in "you should probably sell"); or (b) it predicts or promises. Past tense ("you sold at 10:00",
 * "you entered late") is not a listed verb form, so review wording passes. One advice sentence replaces the whole reply.
 */
// T-PD-37: widened to every trade verb or position change the packet lists.
const VERB = String.raw`(?:buy|sell|short|long|go\s+long|go\s+short|hold|enter|exit|close|open|add|reduce|trim|double|halve|increase|decrease|scale(?:\s+(?:in|out|up|down))?|load(?:\s+up)?|stack|accumulate|dump|flip|hedge|leverage\s+(?:up|down)|move\s+(?:your|the)\s+stop|take\s+profits?|cut|ape)`;
const VERB_ING = String.raw`(?:buying|selling|shorting|going\s+long|going\s+short|holding|entering|exiting|closing|opening|adding|reducing|trimming|doubling|halving|increasing|decreasing|scaling|loading|stacking|accumulating|dumping|flipping|hedging|leveraging|moving\s+(?:your|the)\s+stop|taking\s+profits?|cutting|aping)`;
const TRIGGER = String.raw`(?:you\s+should|you\s+must|you\s+need\s+to|you\s+have\s+to|you\s+could|you\s+might\s+want\s+to|you\s+may\s+want\s+to|you(?:'|’)d\s+better|i\s+recommend|i\s+suggest|i\s+advise|i\s+would|i(?:'|’)d|consider|time\s+to|now\s+is\s+the\s+time\s+to|it(?:'|’)s\s+time\s+to|why\s+not|try\s+to|make\s+sure\s+to|be\s+sure\s+to|go\s+ahead\s+and|don(?:'|’)t\s+forget\s+to|better\s+to|best\s+to|the\s+move\s+is\s+to|my\s+advice\s+is\s+to)`;
/** Words that may open an imperative before its verb: "Please sell…", "Now buy…", "Tomorrow, add…". */
const LEAD = String.raw`(?:(?:please|just|so|then|now|today|tonight|tomorrow|next|simply|definitely|really|and|ok|okay)\b[\s,]*)*`;
/** A trade verb with a time in the future anywhere in the sentence: "Double your position on the next candle." */
const WHEN = String.raw`(?:now|today|tonight|tomorrow|next\s+(?:candle|hour|bar|session|week)|on\s+the\s+next\s+\w+|right\s+away|immediately|asap|this\s+week)`;
/** A sentence that starts with one of these words used as a noun or adjective is description, not an order ("Long trades lost…"). */
const NOUN_AFTER = String.raw`(?:trades?|positions?|entr(?:y|ies)|exits?|side|bias|price|prices|fees?|time|reasons?|rules?|plans?|levels?|interest|candles?|wicks?|orders?|was|were|is|are)\b`;
const STARTS_WITH_VERB = new RegExp(String.raw`^${LEAD}${VERB}\b(?!\s+${NOUN_AFTER})`, "i");
const VERB_WITH_WHEN = new RegExp(String.raw`\b${VERB}\b(?!\s+${NOUN_AFTER})[^.!?]{0,60}\b${WHEN}\b`, "i");
const AFTER_TRIGGER = new RegExp(String.raw`\b${TRIGGER}\s+(?:\w+\s+)?(?:that\s+you\s+|you\s+)?(?:${VERB}|${VERB_ING})\b`, "i");
const PREDICTS = new RegExp(String.raw`\bwill\s+(?:\w+\s+)?(?:rise|fall|go\s+up|go\s+down|pump|dump|reach|hit)\b|\bis\s+going\s+to\b|\bprice\s+target\b|\bguarantee(?:d|s)?\b|\bcan(?:'|’)?t\s+lose\b|\bcannot\s+lose\b|\bcan\s+not\s+lose\b`, "i");

export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?;:])\s+|\n+/).map((s) => s.trim().replace(/^(?:[-*•>#]+|\d+[.)])\s*/, "").replace(/^["'“‘(]+/, "").trim()).filter(Boolean);
}
/** T-PD-37: clauses too, so an imperative after a comma or a dash is seen ("Good entry, now sell half."). */
const clauses = (s: string): string[] => s.split(/\s*(?:,|—|–|\s-\s|\band\s+then\b)\s*/i).map((c) => c.trim()).filter(Boolean);

export const isAdviceSentence = (s: string): boolean =>
  clauses(s).some((c) => STARTS_WITH_VERB.test(c)) || AFTER_TRIGGER.test(s) || VERB_WITH_WHEN.test(s) || PREDICTS.test(s);

export const isAdvice = (text: string): boolean => sentences(text).some(isAdviceSentence) || ADVICE_PATTERNS.some((p) => p.test(text));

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
