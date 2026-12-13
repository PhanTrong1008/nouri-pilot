import { defineConfig } from 'vitest/config'

// Unit tests only. test/ holds the integration suite (vitest.integration.config.ts).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    restoreMocks: true,
  },
})
