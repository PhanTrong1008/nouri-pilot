/**
 * The goal routes without a database, as the API runs without DATABASE_URL: authentication first,
 * then validation and body errors, then the missing-database 500. Fixture values are illustrative,
 * not advice.
 */
import { ApiErrorSchema, type GoalsInput } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import { createApp, MAX_BODY_BYTES } from '../app'
import { loadConfig } from '../config/env'
import { createLogger } from '../lib/logger'

const USER_ID = '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21'

const lines: string[] = []
const app = createApp({
  config: loadConfig({
    NODE_ENV: 'test',
    WEB_URL: 'http://localhost:3000',
    AI_SERVICE_URL: 'http://127.0.0.1:8000',
    AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
    SUPABASE_URL: 'http://127.0.0.1:54321',
  }),
  logger: createLogger((_level, line) => lines.push(line)),
  verifyAccessToken: async (token) =>
    token === 'valid' ? { id: USER_ID, email: null } : undefined,
})

const signedIn = { Authorization: 'Bearer valid', 'Content-Type': 'application/json' }
const goals: GoalsInput = {
  energyKcal: 2_200,
  proteinG: 120,
  carbohydrateG: 250,
  fatG: 70,
  weightKg: 72.5,
}

/** One request through the whole app. A string body is sent as is; anything else as JSON. */
function send(method: string, path: string, headers: Record<string, string>, body?: unknown) {
  return app.request(path, {
    method,
    headers,
    body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  })
}

async function expectError(res: Response, status: number, code: string, message?: string) {
  expect(res.status).toBe(status)
  expect(ApiErrorSchema.parse(await res.json()).error).toEqual({
    code,
    message: message ?? expect.any(String),
    requestId: res.headers.get('X-Request-Id'),
  })
}

describe('without a token', () => {
  it.each([
    ['GET', undefined],
    ['PUT', { energyKcal: 2000.5 }],
  ])('%s /api/v1/goals is a 401 before any validation', async (method, body) => {
    const res = await send(method, '/api/v1/goals', { 'Content-Type': 'application/json' }, body)

    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer')
    await expectError(res, 401, 'unauthorized', 'Sign in to continue')
  })
})

describe('invalid input is a 400 validation_failed', () => {
  // A PUT replaces every goal, so an unset goal is sent as null: a missing key is not "no goal".
  const { fatG: _fatG, ...withoutFat } = goals
  it.each([
    ['an energy goal that is not a whole number', { ...goals, energyKcal: 2000.5 }],
    ['a protein goal of 0', { ...goals, proteinG: 0 }],
    ['a carbohydrate goal over 2000 g', { ...goals, carbohydrateG: 2_001 }],
    ['a weight goal over 500 kg', { ...goals, weightKg: 500.01 }],
    ['a goal sent as a string', { ...goals, energyKcal: '2200' }],
    ['a goal left out', withoutFat],
  ])('PUT with %s', async (_case, body) => {
    const res = await send('PUT', '/api/v1/goals', signedIn, body)

    await expectError(res, 400, 'validation_failed', 'Invalid request json')
  })
})

describe('PUT body errors', () => {
  it('malformed JSON is a 400 bad_request', async () => {
    const res = await send('PUT', '/api/v1/goals', signedIn, '{"energyKcal":')

    await expectError(res, 400, 'bad_request')
  })

  it('a body that is not JSON is a 415 bad_request', async () => {
    const res = await send(
      'PUT',
      '/api/v1/goals',
      { ...signedIn, 'Content-Type': 'text/plain' },
      JSON.stringify(goals),
    )

    await expectError(res, 415, 'bad_request')
  })

  it('no body and no Content-Type is a 400 validation_failed', async () => {
    const res = await send('PUT', '/api/v1/goals', { Authorization: 'Bearer valid' })

    await expectError(res, 400, 'validation_failed', 'Invalid request json')
  })

  it('a body over 1 MiB is a 413 payload_too_large', async () => {
    const res = await send('PUT', '/api/v1/goals', signedIn, 'x'.repeat(MAX_BODY_BYTES + 1))

    await expectError(res, 413, 'payload_too_large', 'Request body is too large')
  })
})

describe('without a database', () => {
  it.each([
    ['GET', undefined],
    ['PUT', goals],
  ])(
    '%s /api/v1/goals is a 500 whose log line, not response, names DATABASE_URL',
    async (method, body) => {
      const res = await send(method, '/api/v1/goals', signedIn, body)
      const text = await res.text()

      expect(res.status).toBe(500)
      expect(JSON.parse(text)).toEqual({
        error: {
          code: 'internal_error',
          message: 'Internal server error',
          requestId: res.headers.get('X-Request-Id'),
        },
      })
      expect(text).not.toContain('DATABASE_URL')
      const failures = lines.filter((line) => {
        const entry = JSON.parse(line)
        return (
          entry.event === 'request_failed' && entry.requestId === res.headers.get('X-Request-Id')
        )
      })
      expect(failures).toHaveLength(1)
      expect(failures[0]).toContain('DATABASE_URL is not set')
    },
  )
})

it('the OpenAPI document lists both operations behind supabaseAuth', async () => {
  const doc = (await (await app.request('/api/v1/openapi.json')).json()) as {
    components: { schemas: Record<string, unknown> }
  }
  const operation = { security: [{ supabaseAuth: [] }], tags: ['Goals'] }

  expect(doc).toMatchObject({
    paths: {
      '/api/v1/goals': {
        get: { operationId: 'getGoals', ...operation },
        put: { operationId: 'replaceGoals', ...operation },
      },
    },
  })
  expect(Object.keys(doc.components.schemas)).toEqual(
    expect.arrayContaining(['Goals', 'GoalsInput']),
  )
})
