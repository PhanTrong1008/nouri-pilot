/**
 * The meal routes without a database, as the API runs without DATABASE_URL: authentication first,
 * then validation and body errors, then the missing-database 500. SQL behaviour is covered by
 * test/meals.integration.test.ts. Fixture values are illustrative, not real nutrition data.
 */
import { ApiErrorSchema, type MealInput } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import { createApp, MAX_BODY_BYTES } from '../app'
import { loadConfig } from '../config/env'
import { createLogger } from '../lib/logger'

const USER_ID = '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21'
const MEAL_ID = '5d0c8a3e-2b7f-4e19-8c6a-3f1e9d2b7a40'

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
const item = {
  description: 'Rice',
  quantity: 150,
  unit: 'g',
  energyKcal: 195,
  proteinG: 4.05,
  carbohydrateG: 42.3,
  fatG: 0.45,
}
const meal: MealInput = {
  mealType: 'lunch',
  localDate: '2026-12-05',
  localTime: '12:30',
  timezone: 'Europe/Berlin',
  items: [item],
}
const replacement = { ...meal, version: '2026-12-05T10:15:30.123456Z' }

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
    ['GET', '/api/v1/meals', undefined], // no date
    ['POST', '/api/v1/meals', { items: [] }],
    ['PUT', '/api/v1/meals/not-a-uuid', { items: [] }],
    ['DELETE', '/api/v1/meals/not-a-uuid', undefined],
  ])('%s %s is a 401 before any validation', async (method, path, body) => {
    const res = await send(method, path, { 'Content-Type': 'application/json' }, body)

    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer')
    await expectError(res, 401, 'unauthorized', 'Sign in to continue')
  })
})

describe('invalid input is a 400 validation_failed', () => {
  it.each([
    ['no date', ''],
    ['an impossible date', '?date=2026-02-30'],
    ['a date before 2000', '?date=1999-12-31'],
    ['a repeated date', '?date=2026-12-05&date=2026-12-06'],
  ])('GET with %s', async (_case, query) => {
    const res = await send('GET', `/api/v1/meals${query}`, signedIn)

    await expectError(res, 400, 'validation_failed', 'Invalid request query')
  })

  it.each([
    ['PUT', replacement],
    ['DELETE', undefined],
  ])('%s with a mealId that is not a UUID', async (method, body) => {
    const res = await send(method, '/api/v1/meals/not-a-uuid', signedIn, body)

    await expectError(res, 400, 'validation_failed', 'Invalid request param')
  })

  // A nutrient must be sent as null when unknown: a missing value is not unknown.
  const { fatG: _fatG, ...withoutFat } = item
  it.each([
    ['a blank description', { ...meal, items: [{ ...item, description: '   ' }] }],
    ['no items', { ...meal, items: [] }],
    ['31 items', { ...meal, items: Array.from({ length: 31 }, () => item) }],
    ['a UTC offset as the time zone', { ...meal, timezone: '+05:00' }],
    ['a negative nutrient', { ...meal, items: [{ ...item, proteinG: -0.1 }] }],
    ['a nutrient left out', { ...meal, items: [withoutFat] }],
  ])('POST with %s', async (_case, body) => {
    const res = await send('POST', '/api/v1/meals', signedIn, body)

    await expectError(res, 400, 'validation_failed', 'Invalid request json')
  })

  it('PUT without a version', async () => {
    const res = await send('PUT', `/api/v1/meals/${MEAL_ID}`, signedIn, meal)

    await expectError(res, 400, 'validation_failed', 'Invalid request json')
  })

  it('never echoes or logs the submitted value', async () => {
    const marker = 'marker-meal-text-'
    const description = marker.repeat(20).slice(0, 201)

    const res = await send('POST', '/api/v1/meals', signedIn, {
      ...meal,
      items: [{ ...item, description }],
    })

    expect(res.status).toBe(400)
    expect(await res.text()).not.toContain(marker)
    expect(lines.join('\n')).not.toContain(marker)
  })
})

describe('POST body errors', () => {
  it('malformed JSON is a 400 bad_request', async () => {
    const res = await send('POST', '/api/v1/meals', signedIn, '{"mealType":')

    await expectError(res, 400, 'bad_request')
  })

  it('a body that is not JSON is a 415 bad_request', async () => {
    const res = await send(
      'POST',
      '/api/v1/meals',
      { ...signedIn, 'Content-Type': 'text/plain' },
      JSON.stringify(meal),
    )

    await expectError(res, 415, 'bad_request')
  })

  it('no body and no Content-Type is a 400 validation_failed', async () => {
    const res = await send('POST', '/api/v1/meals', { Authorization: 'Bearer valid' })

    await expectError(res, 400, 'validation_failed', 'Invalid request json')
  })

  it('a body over 1 MiB is a 413 payload_too_large', async () => {
    const res = await send('POST', '/api/v1/meals', signedIn, 'x'.repeat(MAX_BODY_BYTES + 1))

    await expectError(res, 413, 'payload_too_large', 'Request body is too large')
  })
})

describe('without a database', () => {
  it.each([
    ['GET', '/api/v1/meals?date=2026-12-05', undefined],
    ['POST', '/api/v1/meals', meal],
    ['PUT', `/api/v1/meals/${MEAL_ID}`, replacement],
    ['DELETE', `/api/v1/meals/${MEAL_ID}`, undefined],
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

it('the OpenAPI document lists the four operations behind supabaseAuth', async () => {
  const doc = (await (await app.request('/api/v1/openapi.json')).json()) as {
    components: { schemas: Record<string, unknown> }
  }
  const operation = { security: [{ supabaseAuth: [] }], tags: ['Meals'] }

  expect(doc).toMatchObject({
    paths: {
      '/api/v1/meals': {
        get: { operationId: 'listMeals', ...operation },
        post: { operationId: 'createMeal', ...operation },
      },
      '/api/v1/meals/{mealId}': {
        put: { operationId: 'replaceMeal', ...operation, responses: { 409: expect.any(Object) } },
        delete: { operationId: 'deleteMeal', ...operation },
      },
    },
  })
  expect(Object.keys(doc.components.schemas)).toEqual(
    expect.arrayContaining([
      'Meal',
      'MealItem',
      'MealInput',
      'MealItemInput',
      'MealReplace',
      'MealListResponse',
      'NutritionTotals',
      'NutrientTotal',
    ]),
  )
  // HH:MM is a pattern: OpenAPI's `format: time` would promise HH:MM:SS with a UTC offset.
  for (const name of ['MealInput', 'Meal']) {
    const localTime = { type: 'string', pattern: expect.any(String) }
    expect(doc.components.schemas[name]).toMatchObject({ properties: { localTime } })
    expect(doc.components.schemas[name]).not.toHaveProperty('properties.localTime.format')
  }
})
