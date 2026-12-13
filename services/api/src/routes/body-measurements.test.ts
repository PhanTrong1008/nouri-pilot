/**
 * The body measurement routes without a database, as the API runs without DATABASE_URL:
 * authentication first, then validation and body errors, then the missing-database 500. Fixture
 * values are illustrative, not anyone's measurements.
 */
import { ApiErrorSchema, type BodyMeasurementInput } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import { createApp, MAX_BODY_BYTES } from '../app'
import { loadConfig } from '../config/env'
import { createLogger } from '../lib/logger'

const USER_ID = '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21'
const DAY = '/api/v1/body-measurements/2026-12-05'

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
const measurement: BodyMeasurementInput = {
  weightKg: 72.4,
  heightCm: 178,
  bodyFatPercent: 18.5,
  bustCm: 98,
  waistCm: 84.5,
  hipsCm: 97.25,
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
    ['GET', '/api/v1/body-measurements', undefined],
    ['PUT', '/api/v1/body-measurements/2026-02-30', {}],
    ['DELETE', '/api/v1/body-measurements/2026-02-30', undefined],
  ])('%s %s is a 401 before any validation', async (method, path, body) => {
    const res = await send(method, path, { 'Content-Type': 'application/json' }, body)

    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer')
    await expectError(res, 401, 'unauthorized', 'Sign in to continue')
  })
})

describe('invalid input is a 400 validation_failed', () => {
  it.each([
    ['PUT', '2026-02-30', measurement],
    ['PUT', '1999-12-31', measurement],
    ['DELETE', '2026-02-30', undefined],
    ['DELETE', 'today', undefined],
  ])('%s with the date %s', async (method, date, body) => {
    const res = await send(method, `/api/v1/body-measurements/${date}`, signedIn, body)

    await expectError(res, 400, 'validation_failed', 'Invalid request param')
  })

  // A check-in replaces the day's values, so one not measured is sent as null: a missing key is
  // not "not measured".
  const { hipsCm: _hipsCm, ...withoutHips } = measurement
  it.each([
    [
      'no value measured',
      {
        weightKg: null,
        heightCm: null,
        bodyFatPercent: null,
        bustCm: null,
        waistCm: null,
        hipsCm: null,
      },
    ],
    ['a value left out', withoutHips],
    ['a weight of 0', { ...measurement, weightKg: 0 }],
    ['a body fat over 75 percent', { ...measurement, bodyFatPercent: 75.01 }],
    ['a value sent as a string', { ...measurement, waistCm: '84.5' }],
  ])('PUT with %s', async (_case, body) => {
    const res = await send('PUT', DAY, signedIn, body)

    await expectError(res, 400, 'validation_failed', 'Invalid request json')
  })
})

describe('PUT body errors', () => {
  it('malformed JSON is a 400 bad_request', async () => {
    const res = await send('PUT', DAY, signedIn, '{"weightKg":')

    await expectError(res, 400, 'bad_request')
  })

  it('a body that is not JSON is a 415 bad_request', async () => {
    const res = await send(
      'PUT',
      DAY,
      { ...signedIn, 'Content-Type': 'text/plain' },
      JSON.stringify(measurement),
    )

    await expectError(res, 415, 'bad_request')
  })

  it('no body and no Content-Type is a 400 validation_failed', async () => {
    const res = await send('PUT', DAY, { Authorization: 'Bearer valid' })

    await expectError(res, 400, 'validation_failed', 'Invalid request json')
  })

  it('a body over 1 MiB is a 413 payload_too_large', async () => {
    const res = await send('PUT', DAY, signedIn, 'x'.repeat(MAX_BODY_BYTES + 1))

    await expectError(res, 413, 'payload_too_large', 'Request body is too large')
  })
})

describe('without a database', () => {
  it.each([
    ['GET', '/api/v1/body-measurements', undefined],
    ['PUT', DAY, measurement],
    ['DELETE', DAY, undefined],
  ])(
    '%s %s is a 500 whose log line, not response, names DATABASE_URL',
    async (method, path, body) => {
      const res = await send(method, path, signedIn, body)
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

it('the OpenAPI document lists the three operations behind supabaseAuth', async () => {
  const doc = (await (await app.request('/api/v1/openapi.json')).json()) as {
    components: { schemas: Record<string, unknown> }
  }
  const operation = { security: [{ supabaseAuth: [] }], tags: ['Body'] }

  expect(doc).toMatchObject({
    paths: {
      '/api/v1/body-measurements': {
        get: { operationId: 'listBodyMeasurements', ...operation },
      },
      '/api/v1/body-measurements/{date}': {
        put: { operationId: 'saveBodyMeasurement', ...operation },
        delete: {
          operationId: 'deleteBodyMeasurement',
          ...operation,
          responses: { 404: expect.any(Object) },
        },
      },
    },
  })
  expect(Object.keys(doc.components.schemas)).toEqual(
    expect.arrayContaining([
      'BodyMeasurement',
      'BodyMeasurementInput',
      'BodyMeasurementListResponse',
    ]),
  )
})
