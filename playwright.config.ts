import { randomBytes } from 'node:crypto'
import { defineConfig, devices } from '@playwright/test'

const ci = Boolean(process.env.CI)
// Stop servers with SIGTERM so they can close cleanly instead of being SIGKILLed.
const gracefulShutdown = { signal: 'SIGTERM', timeout: 2000 } as const

export default defineConfig({
  testDir: 'e2e/browser',
  forbidOnly: ci,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    // Required with several web servers: Playwright only infers baseURL from a single server.
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    // Mantine skips its transitions under reduced motion (apps/web/src/theme.ts), so a dialog or
    // menu is in place as soon as it opens.
    reducedMotion: 'reduce',
  },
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
        // The API needs AI and Supabase settings to boot, but these tests call neither service.
        AI_SERVICE_URL: 'http://127.0.0.1:8000',
        AI_SERVICE_TOKEN: randomBytes(32).toString('base64url'),
        SUPABASE_URL: 'http://127.0.0.1:54321',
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
