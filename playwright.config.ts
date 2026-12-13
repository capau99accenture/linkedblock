import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a production build on port 3200 with its own SQLite file
 * (prisma/e2e.db), so the demo database is never touched. Run `npm run build` first.
 * Set E2E_BASE_URL to test an already running server instead (it must use a seeded DB).
 */
const PORT = 3200;
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    trace: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: external
    ? undefined
    : {
        // Fresh migrated + seeded database, then the production server.
        command: `npx prisma migrate deploy && npx tsx prisma/seed.ts && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}/api/health`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          DATABASE_URL: "file:./prisma/e2e.db",
          APP_BASE_URL: `http://localhost:${PORT}`,
          DISABLE_RATE_LIMIT: "1",
        },
      },
});
