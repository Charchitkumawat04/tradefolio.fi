import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            // never the real key in tests; the provider is mocked
            COINGECKO_API_KEY: "test-key-not-real",
            // production wrangler.toml allows no browser origin; the CORS tests need one configured origin
            CORS_ORIGINS: "http://localhost:8081,http://localhost:3000",
          },
        },
      }),
    ],
    test: { setupFiles: ["./test/apply-migrations.ts"] },
    server: { fs: { allow: [path.join(import.meta.dirname, "..")] } },
  };
});
