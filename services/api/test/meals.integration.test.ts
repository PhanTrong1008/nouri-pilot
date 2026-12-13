/**
 * The meal routes against the disposable Supabase Postgres (test/database.ts), through createApp with
 * an injected token verifier, so auth, validation, the error handler and SQL all run for real.
 * Fixture values are illustrative, not real nutrition data.
 */
import { randomUUID } from 'node:crypto'
import {
  ApiErrorSchema,
  type MealInput,
  type MealItemInput,
  MealListResponseSchema,
  MealSchema,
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

async function logMeal(headers: Record<string, string>, input: MealInput) {
  const res = await call(headers, 'POST', '/api/v1/meals', input)
  expect(res).toMatchObject({ status: 201 })
  return MealSchema.parse(res.body)
}

/** PUTs the meal's complete new state, edited from `meal.version`. */
function replace(
  headers: Record<string, string>,
  meal: { id: string; version: string },
  input: MealInput,
) {
  return call(headers, 'PUT', `/api/v1/meals/${meal.id}`, { ...input, version: meal.version })
}

async function listDay(headers: Record<string, string>, date: string) {
  const res = await call(headers, 'GET', `/api/v1/meals?date=${date}`)
  expect(res).toMatchObject({ status: 200 })
  return MealListResponseSchema.parse(res.body)
}

const food = (description: string, values: Partial<MealItemInput> = {}): MealItemInput => ({
  description,
  quantity: 1,
  unit: 'serving',
  energyKcal: null,
  proteinG: null,
  carbohydrateG: null,
  fatG: null,
  ...values,
})

const mealInput = (values: Partial<MealInput> = {}): MealInput => ({
  mealType: 'lunch',
  localDate: '2026-12-05',
  localTime: '12:30',
  timezone: 'Europe/Berlin',
  items: [food('Rice')],
  ...values,
})

/** An item as the API stores it from user input. */
const stored = (item: MealItemInput) => ({
  ...item,
  id: expect.any(String),
  nutritionSource: 'user_entered',
})

describe('meals', () => {
  it('are dated in their own zone, with items in entry order', async () => {
    const user = await newUser()

    const meal = await logMeal(
      user,
      mealInput({
        mealType: 'dinner',
        localTime: '23:30',
        timezone: 'America/Los_Angeles',
        items: [food('C', { energyKcal: 100.555 }), food('A'), food('B', { energyKcal: 50 })],
      }),
    )

    expect(meal).toMatchObject({
      eatenAt: '2026-12-06T07:30:00.000Z',
      localDate: '2026-12-05',
      localTime: '23:30',
    })
    expect(meal.items).toEqual([
      stored(food('C', { energyKcal: 100.56 })),
      stored(food('A')),
      stored(food('B', { energyKcal: 50 })),
    ])
    // Move C's row to the end of the table, so only the read's ORDER BY id keeps C first.
    await db.$client`
      with moved as (
        delete from app.meal_items where meal_id = ${meal.id} and description = 'C' returning *
      )
      insert into app.meal_items select * from moved`
    expect((await listDay(user, '2026-12-05')).meals).toEqual([meal])
    expect((await listDay(user, '2026-12-06')).meals).toEqual([])
  })

  it('leave one profile row when two first meals race', async () => {
    const user = await newUser()
    const userId = user.Authorization.slice('Bearer '.length) // tokens are user ids

    const responses = await Promise.all([
      call(user, 'POST', '/api/v1/meals', mealInput()),
      call(user, 'POST', '/api/v1/meals', mealInput()),
    ])

    expect(responses.map((res) => res.status)).toEqual([201, 201])
    expect(
      await db.$client`select count(*)::int as count from app.user_profiles where id = ${userId}`,
    ).toEqual([{ count: 1 }])
  })

  it('are totalled per day, counting unknown values instead of adding them as 0', async () => {
    const user = await newUser()
    const dinner = await logMeal(
      user,
      mealInput({
        localTime: '19:00',
        items: [food('Soup', { energyKcal: 200.2, proteinG: 0.2 })],
      }),
    )
    const breakfast = await logMeal(
      user,
      mealInput({
        localTime: '08:00',
        items: [food('Toast', { energyKcal: 100.1, proteinG: 0.1 }), food('Tea', { proteinG: 0 })],
      }),
    )
    await logMeal(
      user,
      mealInput({
        localDate: '2026-12-06',
        items: [food('Rice', { energyKcal: 500, proteinG: 5 })],
      }),
    )

    const day = await listDay(user, '2026-12-05')

    expect(day.meals.map((meal) => meal.id)).toEqual([breakfast.id, dinner.id])
    expect(day.totals).toEqual({
      energyKcal: { sum: 300.3, unknownItems: 1 },
      proteinG: { sum: 0.3, unknownItems: 0 },
      carbohydrateG: { sum: 0, unknownItems: 3 },
      fatG: { sum: 0, unknownItems: 3 },
    })
  })

  it('are replaced with their whole item list from the current version', async () => {
    const user = await newUser()
    const created = await logMeal(user, mealInput({ items: [food('Rice'), food('Beans')] }))
    const items = [food('Apple', { energyKcal: 52 }), food('Pear')]

    // 02:30 does not exist in New York on 2026-03-08: the clocks jump from 02:00 to 03:00.
    const res = await replace(
      user,
      created,
      mealInput({
        mealType: 'dinner',
        localDate: '2026-03-08',
        localTime: '02:30',
        timezone: 'America/New_York',
        items,
      }),
    )

    expect(res.status).toBe(200)
    const replaced = MealSchema.parse(res.body)
    expect(replaced).toMatchObject({
      id: created.id,
      mealType: 'dinner',
      localDate: '2026-03-08',
      localTime: '03:30',
    })
    expect(replaced.version).not.toBe(created.version)
    expect(replaced.items).toEqual(items.map(stored))
    const oldIds = created.items.map((item) => item.id)
    expect(replaced.items.filter((item) => oldIds.includes(item.id))).toEqual([])
  })

  it('refuse a stale version with 409 conflict and keep the current state', async () => {
    const user = await newUser()
    const created = await logMeal(user, mealInput())
    const current = await replace(user, created, mealInput({ items: [food('Beans')] }))
    expect(current.status).toBe(200)

    const stale = await replace(user, created, mealInput({ items: [food('Bread')] }))

    expect(stale.status).toBe(409)
    expect(ApiErrorSchema.parse(stale.body).error.code).toBe('conflict')
    expect((await listDay(user, '2026-12-05')).meals).toEqual([current.body])
  })

  it('get a new version on every write, so one of two concurrent replaces gets 409', async () => {
    const user = await newUser()
    const created = await logMeal(user, mealInput())
    const first = await replace(user, created, mealInput({ items: [food('Beans')] }))
    const second = await replace(user, first.body, mealInput({ items: [food('Bread')] }))

    expect([first.status, second.status]).toEqual([200, 200])
    expect(new Set([created.version, first.body.version, second.body.version]).size).toBe(3)

    const race = await Promise.all([
      replace(user, second.body, mealInput({ items: [food('Apple')] })),
      replace(user, second.body, mealInput({ items: [food('Pear')] })),
    ])

    expect(race.map((res) => res.status).toSorted()).toEqual([200, 409])
  })

  it('of another user look missing: 404, never 409, and they stay unchanged', async () => {
    const owner = await newUser()
    const other = await newUser()
    const meal = await logMeal(owner, mealInput())
    const put = (mealId: string) =>
      replace(other, { id: mealId, version: meal.version }, mealInput({ items: [food('Bread')] }))
    const remove = (mealId: string) => call(other, 'DELETE', `/api/v1/meals/${mealId}`)

    const responses = [
      await put(meal.id),
      await put(randomUUID()),
      await remove(meal.id),
      await remove(randomUUID()),
    ]

    // The same body for another user's meal as for a random id, apart from the request id.
    for (const res of responses) {
      expect(res).toEqual({
        status: 404,
        body: {
          error: { code: 'not_found', message: 'Meal not found', requestId: expect.any(String) },
        },
      })
    }
    expect((await listDay(other, meal.localDate)).meals).toEqual([])
    expect((await listDay(owner, meal.localDate)).meals).toEqual([meal])
  })

  it('store the input limits unchanged', async () => {
    const user = await newUser()
    const items = [
      food('Largest', {
        quantity: 1_000_000,
        energyKcal: 1_000_000,
        proteinG: 100_000,
        carbohydrateG: 100_000,
        fatG: 100_000,
      }),
      food('Smallest', { quantity: 0.001, energyKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 }),
    ]

    const meal = await logMeal(user, mealInput({ items }))

    expect(meal.items).toEqual(items.map(stored))
  })

  it('are deleted with their items, and a second delete is a 404', async () => {
    const user = await newUser()
    const meal = await logMeal(user, mealInput({ items: [food('Rice'), food('Beans')] }))
    const itemCount = async () =>
      (
        await db.$client<{ count: number }[]>`
          select count(*)::int as count from app.meal_items where meal_id = ${meal.id}`
      )[0]?.count
    expect(await itemCount()).toBe(2)

    expect(await call(user, 'DELETE', `/api/v1/meals/${meal.id}`)).toEqual({
      status: 204,
      body: null,
    })
    expect(await itemCount()).toBe(0)
    expect((await call(user, 'DELETE', `/api/v1/meals/${meal.id}`)).status).toBe(404)
  })

  it('ignore an owner and a provenance chosen by the client', async () => {
    const caller = await newUser()
    const other = await newUser()
    const itemId = randomUUID()

    const res = await call(caller, 'POST', '/api/v1/meals', {
      ...mealInput(),
      userId: other.Authorization.slice('Bearer '.length), // tokens are user ids
      items: [{ ...food('Rice'), id: itemId, nutritionSource: 'catalog' }],
    })

    expect(res.status).toBe(201)
    const meal = MealSchema.parse(res.body)
    expect(meal.items).toEqual([stored(food('Rice'))])
    expect(meal.items[0]?.id).not.toBe(itemId)
    expect((await listDay(caller, meal.localDate)).meals).toEqual([meal])
    expect((await listDay(other, meal.localDate)).meals).toEqual([])
  })
})
