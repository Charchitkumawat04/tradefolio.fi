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
          },
        },
      }),
    ],
    test: { setupFiles: ["./test/apply-migrations.ts"] },
    server: { fs: { allow: [path.join(import.meta.dirname, "..")] } },
  };
});
