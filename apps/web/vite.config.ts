/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { z } from 'zod'
import { WebEnvSchema } from './src/lib/env-schema.ts'

export default defineConfig(({ command, mode }) => {
  // The API origin is baked into the bundle, so validate with the runtime schema before building:
  // a missing or malformed value would otherwise ship an app that fails on first load.
  if (command === 'build') {
    const result = WebEnvSchema.safeParse(loadEnv(mode, process.cwd(), 'VITE_'))
    if (!result.success) {
      throw new Error(
        `Invalid web environment for the build (see apps/web/.env.example; on Vercel set it in the project settings):\n${z.prettifyError(result.error)}`,
      )
    }
  }

  return {
    // The router plugin must run before react() so it can split route files before JSX is compiled.
    plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
    // Without this, `vite build` still resolves '@/...' but the dev server and Vitest do not.
    resolve: { tsconfigPaths: true },
    server: { port: 3000, strictPort: true },
    // Vitest runs in mode 'test': never load apps/web/.env there, so unit tests match CI.
    envDir: mode === 'test' ? false : undefined,
    test: {
      // Unit tests live next to the code in src/.
      include: ['src/**/*.test.{ts,tsx}'],
      // Fixtures for every key env.ts validates (also overrides ambient shell values). Nothing
      // listens on the API origin.
      env: {
        VITE_API_URL: 'http://api.test',
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_PUBLISHABLE_KEY: '',
      },
    },
  }
})
