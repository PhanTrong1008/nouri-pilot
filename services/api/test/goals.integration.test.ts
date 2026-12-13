/**
 * The goal routes against the disposable Supabase Postgres (test/database.ts), through createApp with
 * an injected token verifier, so auth, validation, the error handler and SQL all run for real.
 * Fixture values are illustrative, not advice.
 */
import { randomUUID } from 'node:crypto'
import {
  BODY_LIMITS,
  GOAL_LIMITS,
  type GoalsInput,
  GoalsSchema,
  type MealInput,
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

const profileRows = (user: { Authorization: string }) =>
  db.$client`select count(*)::int as count from app.user_profiles where id = ${idOf(user)}`

async function getGoals(headers: Record<string, string>) {
  const res = await call(headers, 'GET', '/api/v1/goals')
  expect(res).toMatchObject({ status: 200 })
  return GoalsSchema.parse(res.body)
}

async function replaceGoals(headers: Record<string, string>, input: GoalsInput) {
  const res = await call(headers, 'PUT', '/api/v1/goals', input)
  expect(res).toMatchObject({ status: 200 })
  return GoalsSchema.parse(res.body)
}

const noGoals: GoalsInput = {
  energyKcal: null,
  proteinG: null,
  carbohydrateG: null,
  fatG: null,
  weightKg: null,
}
const goals: GoalsInput = {
  energyKcal: 2200,
  proteinG: 120,
  carbohydrateG: 250,
  fatG: 70,
  weightKg: 68.5,
}

const meal: MealInput = {
  mealType: 'lunch',
  localDate: '2026-12-05',
  localTime: '12:30',
  timezone: 'Europe/Berlin',
  items: [
    {
      description: 'Rice',
      quantity: 1,
      unit: 'serving',
      energyKcal: null,
      proteinG: null,
      carbohydrateG: null,
      fatG: null,
    },
  ],
}

describe('goals', () => {
  it('are all null for a new user, and reading them creates no profile row', async () => {
    const user = await newUser()

    expect(await getGoals(user)).toEqual(noGoals)
    expect(await profileRows(user)).toEqual([{ count: 0 }])
  })

  it.each([
    [
      'every goal changed',
      { energyKcal: 1800, proteinG: 100, carbohydrateG: 200, fatG: 60, weightKg: 65 },
    ],
    ['some goals, the others cleared', { ...noGoals, energyKcal: 2000, proteinG: 150 }],
    ['every goal cleared', noGoals],
  ] satisfies [string, GoalsInput][])('are replaced as a whole: %s', async (_case, input) => {
    const user = await newUser()
    await replaceGoals(user, goals)

    expect(await replaceGoals(user, input)).toEqual(input)
    expect(await getGoals(user)).toEqual(input)
  })

  it('create the profile row of a user who has logged nothing, and meals can follow', async () => {
    const user = await newUser()

    expect(await replaceGoals(user, goals)).toEqual(goals)

    expect(await profileRows(user)).toEqual([{ count: 1 }])
    expect((await call(user, 'POST', '/api/v1/meals', meal)).status).toBe(201)
    expect(await getGoals(user)).toEqual(goals)
  })

  it('change only the goals in an existing profile row', async () => {
    const user = await newUser()
    await db.$client`
      insert into app.user_profiles (id, display_name, timezone)
      values (${idOf(user)}, 'Ada', 'Europe/Berlin')`
    expect(await getGoals(user)).toEqual(noGoals)

    await replaceGoals(user, goals)

    expect(await getGoals(user)).toEqual(goals)
    expect(
      await db.$client`
        select display_name as "displayName", timezone
        from app.user_profiles where id = ${idOf(user)}`,
    ).toEqual([{ displayName: 'Ada', timezone: 'Europe/Berlin' }])
  })

  it('leave one profile row when they race a first meal', async () => {
    const user = await newUser()

    const responses = await Promise.all([
      call(user, 'PUT', '/api/v1/goals', goals),
      call(user, 'POST', '/api/v1/meals', meal),
    ])

    expect(responses.map((res) => res.status)).toEqual([200, 201])
    expect(await profileRows(user)).toEqual([{ count: 1 }])
    expect(await getGoals(user)).toEqual(goals)
  })

  it('of one user never reach another', async () => {
    const owner = await newUser()
    const other = await newUser()
    await replaceGoals(owner, goals)

    expect(await getGoals(other)).toEqual(noGoals)
    await replaceGoals(other, { ...noGoals, energyKcal: 1500 })
    expect(await getGoals(owner)).toEqual(goals)
  })

  it('ignore a userId chosen by the client', async () => {
    const caller = await newUser()
    const other = await newUser()

    const res = await call(caller, 'PUT', '/api/v1/goals', { ...goals, userId: idOf(other) })

    expect(res).toEqual({ status: 200, body: goals })
    expect(await getGoals(caller)).toEqual(goals)
    expect(await getGoals(other)).toEqual(noGoals)
    expect(await profileRows(other)).toEqual([{ count: 0 }])
  })

  const largest: GoalsInput = {
    energyKcal: GOAL_LIMITS.maxEnergyKcal,
    proteinG: GOAL_LIMITS.maxGrams,
    carbohydrateG: GOAL_LIMITS.maxGrams,
    fatG: GOAL_LIMITS.maxGrams,
    weightKg: BODY_LIMITS.maxWeightKg,
  }
  it.each([
    ['the largest goals unchanged', largest, largest],
    // weight_goal_kg is numeric(5,2).
    ['the weight to 2 decimals', { ...goals, weightKg: 70.555 }, { ...goals, weightKg: 70.56 }],
  ] satisfies [string, GoalsInput, GoalsInput][])('store %s', async (_case, input, stored) => {
    const user = await newUser()

    expect(await replaceGoals(user, input)).toEqual(stored)
    expect(await getGoals(user)).toEqual(stored)
  })
})
