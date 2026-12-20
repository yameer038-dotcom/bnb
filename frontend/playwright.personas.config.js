// Simulated users (see .claude/agents/user-simulator.md): each persona is a spec in personas/ that uses the real app
// in a real browser, with the habits and limits of that person (slow phone, Arabic only, first time hosting...).
// These are explorations, not pass/fail checks, so they have their own config and are not part of `npm run e2e`.
// Run:  BNB_PYTHON=<python> TEST_PORT=8031 npx playwright test -c playwright.personas.config.js --output=personas-results/<name> personas/<name>.spec.js
import { defineConfig, devices } from '@playwright/test'

const PORT = process.env.TEST_PORT || '8031'
const PYTHON = process.env.BNB_PYTHON || 'python'

export default defineConfig({
  testDir: 'personas',
  outputDir: process.env.PERSONA_OUT || 'personas-results',
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, screenshot: 'off', trace: 'off', ...devices['Desktop Chrome'] },
  webServer: {
    command: `"${PYTHON}" ../tools/test_server.py`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: { TEST_PORT: PORT },
  },
})
