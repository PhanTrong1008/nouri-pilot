/**
 * Vitest global setup for the integration suites of packages/db and, through the
 * `@nouri-pilot/db/testing` export, services/api: starts a throwaway Supabase Postgres container,
 * applies the committed migrations, hands its URL to the tests (`inject('databaseUrl')`), and
 * always removes it afterwards. Docker is required; this never skips.
 */
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import type { TestProject } from 'vitest/node'
import { createDb } from '../src/client'

/** The exact image Supabase CLI 3.4.0 runs, so migrations meet Supabase's roles and auth schema. */
const POSTGRES_IMAGE = 'public.ecr.aws/supabase/postgres:17.12.0.002'
const READY_TIMEOUT_MS = 60_000

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
  }
}

export default async function setup(project: TestProject): Promise<() => void> {
  // A random host port bound to loopback only, so parallel runs never collide or leak onto the LAN.
  const containerId = docker(
    'run',
    '-d',
    '--rm',
    '-e',
    'POSTGRES_PASSWORD=postgres',
    '-p',
    '127.0.0.1::5432',
    POSTGRES_IMAGE,
  )
  const removeContainer = () => {
    process.off('exit', removeContainer)
    docker('rm', '-f', containerId)
  }
  // Ctrl+C makes Vitest exit without running global teardown; 'exit' listeners still run (sync).
  process.once('exit', removeContainer)

  try {
    const port = docker('port', containerId, '5432/tcp').split(':').at(-1)
    // `postgres` is the same non-superuser BYPASSRLS owner role that Hono connects as.
    const url = `postgres://postgres:postgres@127.0.0.1:${port}/postgres`
    await waitForPostgres(url)
    await applyMigrations(url)
    project.provide('databaseUrl', url)
  } catch (error) {
    removeContainer()
    throw error
  }
  return removeContainer
}

function docker(...args: string[]): string {
  try {
    return execFileSync('docker', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  } catch (error) {
    // stderr explains a daemon or image problem; it is undefined when the docker binary is missing.
    const stderr = error instanceof Error && 'stderr' in error ? `${error.stderr ?? ''}`.trim() : ''
    throw new Error(
      `The integration tests need Docker installed and running; \`docker ${args[0]}\` failed: ` +
        (stderr || String(error)),
    )
  }
}

/**
 * Retries a real query over TCP. The image first runs a temporary init server on a unix socket
 * (so in-container pg_isready flaps), and Docker Desktop's port proxy accepts TCP connections
 * before Postgres listens (so a bare port probe passes too early).
 */
async function waitForPostgres(url: string): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS
  for (;;) {
    const sql = postgres(url, { max: 1, connect_timeout: 2, onnotice: () => {} })
    try {
      await sql`select 1`
      return
    } catch (error) {
      if (Date.now() > deadline) {
        throw new Error(`Postgres did not accept queries within ${READY_TIMEOUT_MS / 1000} s`, {
          cause: error,
        })
      }
      await sleep(500)
    } finally {
      await sql.end()
    }
  }
}

/** The committed migrations, applied once per run as `just db-migrate` applies them. */
async function applyMigrations(url: string): Promise<void> {
  const { db, close } = createDb({ url, max: 1 })
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
    })
  } finally {
    await close()
  }
}
