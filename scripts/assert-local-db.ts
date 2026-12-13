/**
 * Guard for destructive database recipes (`just db-reset`): exits non-zero unless the
 * DATABASE_MIGRATION_URL that drizzle-kit will use (the shell, else packages/db/.env) points at
 * this machine.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'

const envFile = join(import.meta.dir, '..', 'packages/db/.env')
const localHosts = new Set(['127.0.0.1', 'localhost', '[::1]'])

function fail(message: string): never {
  console.error(`refusing: ${message}`)
  process.exit(1)
}

// Resolve the URL the way drizzle-kit will: an exported value wins (process.loadEnvFile never
// overrides it), and within the file the last assignment wins.
const fromFile = existsSync(envFile)
  ? parseEnv(readFileSync(envFile, 'utf8')).DATABASE_MIGRATION_URL
  : undefined
// biome-ignore lint/suspicious/noUndeclaredEnvVars: db:reset runs this directly, never as a turbo task.
const value = (process.env.DATABASE_MIGRATION_URL || fromFile)?.trim()
if (!value) fail('DATABASE_MIGRATION_URL is not set (shell or packages/db/.env); run `just setup`')

let host: string
try {
  host = new URL(value).hostname
} catch {
  fail('DATABASE_MIGRATION_URL is not a valid URL')
}
if (!localHosts.has(host)) fail(`DATABASE_MIGRATION_URL points at ${host}, not this machine`)
