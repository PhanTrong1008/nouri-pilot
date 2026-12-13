/**
 * The body measurement routes against the disposable Supabase Postgres (test/database.ts), through
 * createApp with an injected token verifier, so auth, validation, the error handler and SQL all run
 * for real. Fixture values are illustrative, not real measurements.
 */
import { randomUUID } from 'node:crypto'
import {
  BODY_LIMITS,
  type BodyMeasurementInput,
  BodyMeasurementListResponseSchema,
  BodyMeasurementSchema,
} from '@nouri-pilot/contracts'
import { createDb } from '@nouri-pilot/db'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { createApp } from '../src/app'
import { loadConfig } from '../src/config/env'
import { createLogger } from '../src/lib/logger'
import type { AuthUser } from '../src/middleware/auth'

const { db, close } = createDb({ url: inject('databaseUrl'), max: 4 })
afterAll(close)

/** Access tokens are user ids; the verifier knows only the users that newUser() created. */
const users = new Map<string, AuthUser>()
const app = createApp({
  config: loadConfig({
    NODE_ENV: 'test',
    WEB_URL: 'http://localhost:3000',
    AI_SERVICE_URL: 'http://127.0.0.1:8000',
    AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
    SUPABASE_URL: 'http://127.0.0.1:54321',
  }),
  logger: createLogger(() => {}),
  db,
  verifyAccessToken: async (token) => users.get(token),
})

/** A new auth user and request headers for them. Raw SQL: auth.users needs only an id. */
async function newUser() {
  const id = randomUUID()
  await db.$client`insert into auth.users (id) values (${id})`
  users.set(id, { id, email: null })
  return { Authorization: `Bearer ${id}`, 'Content-Type': 'application/json' }
}

/** One request through the whole app. `body` is the parsed JSON response, null when it is empty. */
async function call(headers: Record<string, string>, method: string, path: string, body?: unknown) {
  const res = await app.request(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

/** Tokens are user ids. */
const idOf = (user: { Authorization: string }) => user.Authorization.slice('Bearer '.length)

const path = (date: string) => `/api/v1/body-measurements/${date}`

async function save(headers: Record<string, string>, date: string, input: BodyMeasurementInput) {
  const res = await call(headers, 'PUT', path(date), input)
  expect(res).toMatchObject({ status: 200 })
  return BodyMeasurementSchema.parse(res.body)
}

async function list(headers: Record<string, string>) {
  const res = await call(headers, 'GET', '/api/v1/body-measurements')
  expect(res).toMatchObject({ status: 200 })
  return BodyMeasurementListResponseSchema.parse(res.body).measurements
}

/** A check-in with only the given values measured. */
const measured = (values: Partial<BodyMeasurementInput>): BodyMeasurementInput => ({
  weightKg: null,
  heightCm: null,
  bodyFatPercent: null,
  bustCm: null,
  waistCm: null,
  hipsCm: null,
  ...values,
})

describe('body measurements', () => {
  it('are empty for a new user', async () => {
    expect(await list(await newUser())).toEqual([])
  })

  it('are one check-in per day: a second save replaces every value, null clearing it', async () => {
    const user = await newUser()
    const first = measured({ weightKg: 70.5, waistCm: 80, hipsCm: 95 })
    expect(await save(user, '2026-12-05', first)).toEqual({ date: '2026-12-05', ...first })

    const second = measured({ weightKg: 70, heightCm: 172 })
    const replaced = await save(user, '2026-12-05', second)

    expect(replaced).toEqual({ date: '2026-12-05', ...second })
    expect(await list(user)).toEqual([replaced])
  })

  it('are listed newest first', async () => {
    const user = await newUser()
    for (const date of ['2026-01-01', '2026-12-08', '2025-12-31', '2026-12-01']) {
      await save(user, date, measured({ weightKg: 70 }))
    }

    expect((await list(user)).map((check) => check.date)).toEqual([
      '2026-12-08',
      '2026-12-01',
      '2026-01-01',
      '2025-12-31',
    ])
  })

  it('leave one profile row and one check-in when two first saves race', async () => {
    const user = await newUser()

    const responses = await Promise.all([
      call(user, 'PUT', path('2026-12-05'), measured({ weightKg: 70 })),
      call(user, 'PUT', path('2026-12-05'), measured({ weightKg: 71 })),
    ])

    expect(responses.map((res) => res.status)).toEqual([200, 200])
    expect(
      await db.$client`select count(*)::int as count from app.user_profiles where id = ${idOf(user)}`,
    ).toEqual([{ count: 1 }])
    expect(await list(user)).toHaveLength(1)
  })

  it('are deleted per day, and a second delete is a 404', async () => {
    const user = await newUser()
    const kept = await save(user, '2026-12-04', measured({ weightKg: 70 }))
    await save(user, '2026-12-05', measured({ weightKg: 71 }))

    expect(await call(user, 'DELETE', path('2026-12-05'))).toEqual({ status: 204, body: null })
    expect(await list(user)).toEqual([kept])
    expect(await call(user, 'DELETE', path('2026-12-05'))).toEqual({
      status: 404,
      body: {
        error: {
          code: 'not_found',
          message: 'No body measurement on this date',
          requestId: expect.any(String),
        },
      },
    })
  })

  it('of another user are never listed, replaced or deleted', async () => {
    const owner = await newUser()
    const other = await newUser()
    const owned = await save(owner, '2026-12-05', measured({ weightKg: 70 }))

    expect(await list(other)).toEqual([])
    expect((await call(other, 'DELETE', path('2026-12-05'))).status).toBe(404)
    // The same day is the other user's own check-in, whatever userId the body names.
    const res = await call(other, 'PUT', path('2026-12-05'), {
      ...measured({ weightKg: 90 }),
      userId: idOf(owner),
    })
    expect(res).toEqual({
      status: 200,
      body: { date: '2026-12-05', ...measured({ weightKg: 90 }) },
    })
    expect(await list(other)).toEqual([res.body])
    expect(await call(other, 'DELETE', path('2026-12-05'))).toMatchObject({ status: 204 })

    expect(await list(other)).toEqual([])
    expect(await list(owner)).toEqual([owned])
  })

  const largest = measured({
    weightKg: BODY_LIMITS.maxWeightKg,
    heightCm: BODY_LIMITS.maxHeightCm,
    bodyFatPercent: BODY_LIMITS.maxBodyFatPercent,
    bustCm: BODY_LIMITS.maxGirthCm,
    waistCm: BODY_LIMITS.maxGirthCm,
    hipsCm: BODY_LIMITS.maxGirthCm,
  })
  it.each([
    ['the largest values unchanged', largest, largest],
    // Every value is numeric(5,2).
    [
      'values to 2 decimals',
      measured({ weightKg: 70.555, bodyFatPercent: 20.004, waistCm: 80.125 }),
      measured({ weightKg: 70.56, bodyFatPercent: 20, waistCm: 80.13 }),
    ],
  ] satisfies [string, BodyMeasurementInput, BodyMeasurementInput][])(
    'store %s',
    async (_case, input, stored) => {
      const user = await newUser()

      expect(await save(user, '2026-12-05', input)).toEqual({ date: '2026-12-05', ...stored })
      expect(await list(user)).toEqual([{ date: '2026-12-05', ...stored }])
    },
  )

  it('are deleted with the auth user', async () => {
    const user = await newUser()
    await save(user, '2026-12-05', measured({ weightKg: 70 }))
    const rows = () =>
      db.$client`select count(*)::int as count from app.body_measurements where user_id = ${idOf(user)}`
    expect(await rows()).toEqual([{ count: 1 }])

    await db.$client`delete from auth.users where id = ${idOf(user)}`

    expect(await rows()).toEqual([{ count: 0 }])
  })
})
