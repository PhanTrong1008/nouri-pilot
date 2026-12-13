import { defineConfig } from 'vitest/config'

// Unit tests only, no Docker. test/ holds the integration suite (vitest.integration.config.ts).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
