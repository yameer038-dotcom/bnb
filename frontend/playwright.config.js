// End-to-end tests: a real browser against the real app (backend + built frontend on one port).
// Run: npm run e2e   (builds the frontend, starts tools/test_server.py with a throw-away database, runs e2e/).
// Set BNB_PYTHON to the Python that has the backend's packages, for example ../../bnb/backend/.venv/Scripts/python.exe
import { defineConfig, devices } from '@playwright/test'

const PORT = process.env.TEST_PORT || '8010'
const PYTHON = process.env.BNB_PYTHON || 'python'

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e-results',
  fullyParallel: false,
  workers: 1, // one shared database: tests run one after another
  retries: 0,
  timeout: 30_000,
  reporter: [['list'], ['json', { outputFile: 'e2e-results/results.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `"${PYTHON}" ../tools/test_server.py`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: { TEST_PORT: PORT },
  },
})
