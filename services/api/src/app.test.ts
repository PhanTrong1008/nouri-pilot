import { ApiErrorSchema, HealthResponseSchema } from '@nouri-pilot/contracts'
import { describe, expect, test } from 'vitest'
import packageJson from '../package.json' with { type: 'json' }
import { createApp } from './app'
import { loadConfig } from './config/env'
import { createLogger } from './lib/logger'

const WEB_URL = 'http://localhost:3000'

// Fixture configuration: the AI service is never called by these routes. Log lines are dropped.
const app = createApp({
  config: loadConfig({
    NODE_ENV: 'test',
    WEB_URL,
    AI_SERVICE_URL: 'http://127.0.0.1:8000',
    AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
    SUPABASE_URL: 'http://127.0.0.1:54321',
  }),
  logger: createLogger(() => {}),
})

test('GET /api/v1/health returns the health contract and a request id', async () => {
  const res = await app.request('/api/v1/health')

  expect(res.status).toBe(200)
  expect(HealthResponseSchema.parse(await res.json())).toEqual({
    status: 'ok',
    service: 'nouri-pilot-api',
  })
  expect(res.headers.get('X-Request-Id')).toBeTruthy()
})

test('GET /api/v1/openapi.json documents health with named contract schemas', async () => {
  const res = await app.request('/api/v1/openapi.json')

  expect(res.status).toBe(200)
  expect(await res.json()).toMatchObject({
    openapi: '3.1.0',
    info: { title: 'NouriPilot API', version: packageJson.version },
    paths: { '/api/v1/health': { get: expect.any(Object) } },
    components: { schemas: { HealthResponse: expect.any(Object), ApiError: expect.any(Object) } },
  })
})

test('GET /api/v1/docs renders Scalar from the pinned bundle', async () => {
  const res = await app.request('/api/v1/docs')

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Type')).toContain('text/html')
  const html = await res.text()
  expect(html).toContain('https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.85.0/esm.js')
  expect(html).toContain('/api/v1/openapi.json')
})

test('an unknown route returns the not_found envelope with the response request id', async () => {
  const res = await app.request('/no-such-route')

  expect(res.status).toBe(404)
  const body = ApiErrorSchema.parse(await res.json())
  expect(body.error.code).toBe('not_found')
  expect(body.error.requestId).toBe(res.headers.get('X-Request-Id'))
})

test('a body over 1 MiB on /api/v1 is a 413 payload_too_large envelope', async () => {
  const oneMiB = 1024 * 1024
  const post = (bytes: number) =>
    app.request('/api/v1/health', { method: 'POST', body: new Uint8Array(bytes) })

  // Exactly 1 MiB passes the limit and reaches routing (no POST route here, so 404).
  expect((await post(oneMiB)).status).toBe(404)

  const res = await post(oneMiB + 1)
  expect(res.status).toBe(413)
  expect(ApiErrorSchema.parse(await res.json()).error).toEqual({
    code: 'payload_too_large',
    message: 'Request body is too large',
    requestId: res.headers.get('X-Request-Id'),
  })
})

describe('CORS', () => {
  const preflight = (origin: string) =>
    app.request('/api/v1/health', {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'X-Request-Id',
      },
    })

  test('allows a preflight from WEB_URL', async () => {
    const res = await preflight(WEB_URL)

    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(WEB_URL)
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('X-Request-Id')
    expect(res.headers.get('Access-Control-Max-Age')).toBe('600')
  })

  test('gives any other origin no Access-Control-Allow-Origin', async () => {
    const res = await preflight('https://evil.example')

    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  test('lets the web app read X-Request-Id', async () => {
    const res = await app.request('/api/v1/health', { headers: { Origin: WEB_URL } })

    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(WEB_URL)
    expect(res.headers.get('Access-Control-Expose-Headers')).toBe('X-Request-Id')
  })
})
