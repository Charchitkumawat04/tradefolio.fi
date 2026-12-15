declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    COINGECKO_API_KEY: string;
    COINGECKO_BASE_URL: string;
    SIWS_DOMAIN: string;
    SIWS_URI: string;
    SIWS_CHAIN_ID: string;
    CORS_ORIGINS: string;
    APP_VERSION: string;
    // T-PD-03. Secrets (never in a committed file): SOLANA_RPC_URL, PAYMENT_RECIPIENT, SUBSCRIPTION_ALLOWLIST.
    SOLANA_RPC_URL?: string;
    SOLANA_RPC_URL_2?: string; // T-PD-05 finding 3: optional second endpoint (secret, https); it must agree with the first
    CAPITAL_COMMITMENT_FORM?: string;
    CAPITAL_REQUIRED?: string;
    CAPITAL_MIN_MICRO_USD?: string;
    CAPITAL_MAX_MICRO_USD?: string;
    PAYMENTS_ENABLED?: string;
    PAYMENT_RECIPIENT?: string;
    PAYMENT_MINT?: string;
    PAYMENT_AMOUNT?: string;
    PAYMENT_DECIMALS?: string;
    PAYMENT_TOKEN_SYMBOL?: string;
    PAYMENT_MAX_AGE_S?: string;
    SUBSCRIPTION_ALLOWLIST?: string;
    // T-PD-27 B, T-PD-36: the diary coach. ANTHROPIC_API_KEY is a secret (never in a committed file); COACH_MODEL a var. Either missing: 503.
    ANTHROPIC_API_KEY?: string;
    COACH_MODEL?: string;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}

declare module "*?raw" {
  const content: string;
  export default content;
}
