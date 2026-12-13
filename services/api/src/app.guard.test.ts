/**
 * Architecture guards: they scan src/ and the assembled app, and fail on drift. Each one first checks
 * that it found something to check, so a moved file or a broken pattern cannot pass vacuously.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { createApp } from './app'
import { loadConfig } from './config/env'
import { createLogger } from './lib/logger'

const SRC = fileURLToPath(new URL('.', import.meta.url))
/** Every .ts file under src/, relative to it (for example config/env.ts). */
const sourceFiles = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) =>
  file.endsWith('.ts'),
)
const read = (file: string) => readFileSync(join(SRC, file), 'utf8')

test('every exported register*Routes function under src/routes is called in app.ts', () => {
  const registrars = sourceFiles
    .filter((file) => file.startsWith('routes/') && !file.endsWith('.test.ts'))
    .flatMap((file) =>
      [...read(file).matchAll(/export (?:function|const) (register\w*Routes)\b/g)].map(
        (match) => match[1],
      ),
    )
  expect(registrars.length).toBeGreaterThan(0)

  const app = read('app.ts')
  expect(registrars.filter((name) => !new RegExp(`\\b${name}\\(`).test(app))).toEqual([])
})

test('every route is in the OpenAPI document', async () => {
  const app = createApp({
    config: loadConfig({
      NODE_ENV: 'test',
      WEB_URL: 'http://localhost:3000',
      AI_SERVICE_URL: 'http://127.0.0.1:8000',
      AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
      SUPABASE_URL: 'http://127.0.0.1:54321',
    }),
    logger: createLogger(() => {}),
  })
  const notInSpec = new Set([
    '/api/v1/openapi.json', // the document itself
    '/api/v1/docs', // the Scalar page that renders the document
  ])
  const routes = new Set(
    app.routes
      .filter((route) => route.method !== 'ALL') // app.use() middleware, not an endpoint
      .filter((route) => !notInSpec.has(route.path))
      .map((route) => `${route.method} ${route.path}`),
  )
  expect(routes.size).toBeGreaterThan(0)

  const doc = (await (await app.request('/api/v1/openapi.json')).json()) as {
    paths: Record<string, Record<string, unknown>>
  }
  const undocumented = [...routes].filter((route) => {
    const [method = '', path = ''] = route.split(' ')
    // Hono writes path parameters as :id, OpenAPI as {id}.
    const specPath = path.replaceAll(/:([^/]+)/g, '{$1}')
    return doc.paths[specPath]?.[method.toLowerCase()] === undefined
  })
  expect(undocumented).toEqual([])
})

test('process.env is read only in config/env.ts and server.ts', () => {
  const allowed = new Set([
    'server.ts', // the entry point hands process.env to loadConfig
    'config/env.ts', // the one module that interprets environment variables
    'app.guard.test.ts', // this guard names the pattern it searches for
  ])
  // Bun.env and import.meta.env are the same object under other names.
  const readers = sourceFiles.filter((file) =>
    /\bprocess\.env\b|\bBun\.env\b|\bimport\.meta\.env\b/.test(read(file)),
  )
  expect(readers).toContain('server.ts') // the pattern finds the known reader

  expect(readers.filter((file) => !allowed.has(file))).toEqual([])
})

test('runtime code never imports the integration test harness', () => {
  const runtime = sourceFiles.filter((file) => !file.endsWith('.test.ts'))
  expect(runtime).toContain('server.ts') // the scan finds the entry point
  // The harness starts Docker containers, and the API image does not even contain it.
  expect(runtime.filter((file) => read(file).includes('@nouri-pilot/db/testing'))).toEqual([])
})
