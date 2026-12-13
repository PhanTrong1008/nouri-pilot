import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// drizzle-kit runs on Node, which does not load .env files by itself. Relative paths in this file
// resolve against the working directory; the package scripts run inside packages/db.
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './migrations',
  migrations: { schema: 'drizzle', table: '__drizzle_migrations' },
  dbCredentials: {
    // A getter on `url` (not on dbCredentials, which drizzle-kit reads for every command) is only
    // evaluated by commands that connect, so `generate` keeps working without a database.
    get url() {
      const url = process.env.DATABASE_MIGRATION_URL
      if (!url) {
        throw new Error(
          'DATABASE_MIGRATION_URL is not set. Run `just setup` to create packages/db/.env, ' +
            'and `just db-start` to start the local Supabase database.',
        )
      }
      return url
    },
  },
})
