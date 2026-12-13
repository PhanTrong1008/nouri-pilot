/**
 * Vitest global setup for the integration suite: starts the real FastAPI service (services/ai) on a free
 * loopback port with a random service token, hands both to the tests, and always stops the whole
 * process tree afterwards. uv is required; this fails instead of skipping.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import type { TestProject } from 'vitest/node'

const AI_PROJECT = fileURLToPath(new URL('../../ai', import.meta.url))
// Mirrors API_OWNED_CREDENTIALS in services/ai/src/nouri_pilot_ai/core/settings.py.
const API_OWNED_CREDENTIALS = [
  'DATABASE_URL',
  'DATABASE_MIGRATION_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SECRET_KEY',
  'USDA_API_KEY',
]
const READY_TIMEOUT_MS = 60_000
const STOP_TIMEOUT_MS = 10_000

declare module 'vitest' {
  export interface ProvidedContext {
    aiServiceUrl: string
    aiServiceToken: string
  }
}

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const port = await freePort()
  const url = `http://127.0.0.1:${port}`
  const token = randomBytes(32).toString('base64url') // 43 characters
  // The service reads ./.env from its working directory. An empty directory keeps a developer's
  // services/ai/.env out of the run, which `uv run --directory services/ai` would not.
  const cwd = mkdtempSync(join(tmpdir(), 'nouri-pilot-ai-'))

  // The AI service refuses to start when API-owned credentials are in its environment, so a
  // developer shell exporting DATABASE_URL (and similar) must not leak into the child.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !API_OWNED_CREDENTIALS.includes(name)),
  )

  const child = spawn('uv', ['run', '--project', AI_PROJECT, 'python', '-m', 'nouri_pilot_ai'], {
    cwd,
    env: {
      ...env,
      APP_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: String(port),
      AI_SERVICE_TOKEN: token,
    },
    // Its own process group, so teardown can signal uv and the Python process together.
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout?.on('data', (chunk: Buffer) => {
    output += chunk
  })
  child.stderr?.on('data', (chunk: Buffer) => {
    output += chunk
  })
  let exitReason: string | undefined
  child.once('error', (error: NodeJS.ErrnoException) => {
    exitReason =
      error.code === 'ENOENT'
        ? 'could not start: `uv` is not on PATH (install it from https://docs.astral.sh/uv/)'
        : `could not start: ${error.message}`
  })
  child.once('exit', (code, signal) => {
    exitReason ??= `exited during startup (${signal ?? `code ${code}`})`
  })

  // Ctrl+C makes Vitest exit without running teardown; 'exit' listeners still run (synchronously).
  const killGroup = () => signalGroup(child, 'SIGKILL')
  process.once('exit', killGroup)
  const teardown = async () => {
    process.off('exit', killGroup)
    await stop(child)
    rmSync(cwd, { recursive: true, force: true })
  }

  const problem = await waitForHealth(url, () => exitReason)
  if (problem !== undefined) {
    await teardown()
    throw new Error(`The AI service (${AI_PROJECT}) ${problem}.\n--- service output ---\n${output}`)
  }

  project.provide('aiServiceUrl', url)
  project.provide('aiServiceToken', token)
  return teardown
}

/** Resolves undefined once GET /health answers 200, otherwise the reason it never did. */
async function waitForHealth(
  url: string,
  exitReason: () => string | undefined,
): Promise<string | undefined> {
  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    const exited = exitReason()
    if (exited !== undefined) return exited
    try {
      const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1_000) })
      if (response.ok) return undefined
    } catch {
      // Not listening yet.
    }
    await sleep(200)
  }
  return `did not become healthy within ${READY_TIMEOUT_MS / 1000} s`
}

/** SIGTERM for uvicorn's graceful shutdown, then SIGKILL for anything still left in the group. */
async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve))
    signalGroup(child, 'SIGTERM')
    // ref: false, so the losing timer does not keep Vitest alive after a fast exit.
    await Promise.race([exited, sleep(STOP_TIMEOUT_MS, undefined, { ref: false })])
  }
  signalGroup(child, 'SIGKILL')
}

function signalGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  if (child.pid === undefined) return
  try {
    process.kill(-child.pid, signal) // a negative pid targets the whole process group
  } catch {
    // The group has already exited.
  }
}

// shortcut: probes a free port and releases it before uvicorn binds, so another process could take
// it in between. Have uvicorn bind port 0 and report its port if this ever flakes.
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      server.close(() => resolve(port))
    })
  })
}
