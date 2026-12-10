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
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}

declare module "*?raw" {
  const content: string;
  export default content;
}
