import { randomBytes } from 'node:crypto'
import { defineConfig, devices } from '@playwright/test'

const ci = Boolean(process.env.CI)
// Stop servers with SIGTERM so they can close cleanly instead of being SIGKILLed.
const gracefulShutdown = { signal: 'SIGTERM', timeout: 2000 } as const

export default defineConfig({
  testDir: 'e2e/browser',
  forbidOnly: ci,
  reporter: [['list'], ['html', { open: 'never' }]],
  // Required with several web servers: Playwright only infers baseURL from a single server.
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'api',
      // --no-env-file: the smoke test must not depend on a developer's services/api/.env.
      command: 'bun --no-env-file src/server.ts',
      cwd: 'services/api',
      url: 'http://localhost:4000/api/v1/health',
      env: {
        PORT: '4000',
        NODE_ENV: 'test',
        WEB_URL: 'http://localhost:3000',
        // The API needs AI settings to boot, but this smoke test never calls the AI service.
        AI_SERVICE_URL: 'http://127.0.0.1:8000',
        AI_SERVICE_TOKEN: randomBytes(32).toString('base64url'),
      },
      reuseExistingServer: !ci,
      gracefulShutdown,
    },
    {
      name: 'web',
      command: 'bun run dev',
      cwd: 'apps/web',
      url: 'http://localhost:3000',
      env: { VITE_API_URL: 'http://localhost:4000' },
      reuseExistingServer: !ci,
      gracefulShutdown,
    },
  ],
})
