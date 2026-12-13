import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    // A dedicated SQLite file so tests never touch the demo database.
    env: {
      DATABASE_URL: "file:./prisma/test.db",
      DISABLE_RATE_LIMIT: "1",
      SESSION_SECRET: "test-session-secret-not-for-production-0000000000",
      CREDENTIAL_SIGNING_SEED: "1b3d5f7092a4c6e8f0b2d4f6a87f3c1e5a9b2d4f6081a3c5e7f90b1d3f5a7c9e",
      CREDENTIAL_SIGNING_KEY_ID: "proofcareer-test-key-1",
      LEDGER_ADAPTER: "mock",
    },
    // Tests share one database file: run files sequentially.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
