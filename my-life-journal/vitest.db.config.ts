// Runs against a real local Supabase: `npx supabase start` first.
import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["tests/db/**/*.test.ts"], environment: "node", testTimeout: 30_000, hookTimeout: 30_000 },
});
