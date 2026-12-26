import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node", /* On a busy machine, loading the app or a database can take a while. */ testTimeout: 30_000, hookTimeout: 90_000 },
  resolve: { alias: { "@": import.meta.dirname } },
});
