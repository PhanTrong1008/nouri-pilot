import { defineConfig } from 'vitest/config'

// `bun run test:integration`: Hono's AI client against a real FastAPI process (needs uv).
export default defineConfig({
  test: {
    include: ['test/**/*.integration.test.ts'],
    globalSetup: ['test/ai-service.ts'],
  },
})
