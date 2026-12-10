import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Unit tests for pure logic only (no React Native runtime). `@/` mirrors the app's tsconfig alias.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
