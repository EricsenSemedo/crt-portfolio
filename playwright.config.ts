import { defineConfig, devices } from "@playwright/test";

// Not Vite's default 4173: other worktrees on this machine may already be previewing there.
const PORT = 4319;
// Vite serves the build under the GitHub Pages base, so the base URL must include it.
const BASE_URL = `http://127.0.0.1:${PORT}/crt-portfolio/`;

export default defineConfig({
  testDir: "e2e",
  timeout: 240_000,
  expect: { timeout: 15_000 },
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: BASE_URL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Serves dist/ as built; run `bun run build` first.
    command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
