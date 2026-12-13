import { defineConfig } from 'vitest/config'

// `bun run test:integration`: Hono's AI client against a real FastAPI process (needs uv), and the
// meal, goal and body measurement routes against a disposable, migrated Supabase Postgres (needs
// Docker).
export default defineConfig({
  test: {
    include: ['test/**/*.integration.test.ts'],
    globalSetup: ['test/ai-service.ts', 'test/database.ts'],
  },
})
