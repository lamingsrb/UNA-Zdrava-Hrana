// E2E testovi online prodavnice (tests/e2e). Pokreću se preko tests/e2e.sh, koji podiže probnu
// bazu i server i postavlja E2E_BASE_URL i CHROMIUM_PATH. Testovi idu redom (jedan radnik), jer
// dele istu bazu: izmena cene, zatvaranje prodavnice i nalozi osoblja utiču na ostale.
import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000'
const executablePath = process.env.CHROMIUM_PATH || undefined

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  // na zauzetoj mašini jedan test ume da traje duže: E2E_TIMEOUT_S=240
  timeout: Number(process.env.E2E_TIMEOUT_S || 90) * 1000,
  expect: { timeout: 15 * 1000 },
  outputDir: 'test-results',
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'sr-Latn-RS',
    timezoneId: 'Europe/Belgrade',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    navigationTimeout: 45 * 1000,
    actionTimeout: 15 * 1000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 860 },
        launchOptions: executablePath ? { executablePath } : {},
      },
    },
  ],
})
