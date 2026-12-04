import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests. Phase 0 checks the shell and the pattern gallery. The full
 * route smoke test (every route as every persona, acceptance 5) is Phase 7.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // The dev server compiles on first request, so the first tests of a run are slow.
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
