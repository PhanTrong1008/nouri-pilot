/**
 * Local integration check (`just test-integration`, needs Docker): applies the committed migrations
 * to the disposable Supabase Postgres from disposable-postgres.ts and exercises the schema's rules.
 * Fixture values are illustrative, not real nutrition data.
 */
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { eq } from 'drizzle-orm'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'
import { createDb, foods, mealItems, meals, type NewFood, userProfiles } from '../src'

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url))
const { db, close } = createDb({ url: inject('databaseUrl'), max: 1 })
const sql = db.$client

beforeAll(() => migrate(db, { migrationsFolder }))
afterAll(close)

/**
 * Fixture: a new auth user with a profile, a custom food, and one logged meal with one item.
 * auth.users is written with raw SQL: the image's legacy table lacks columns that Drizzle's
 * authUsers expects, and only `id` is required.
 */
async function logMealForNewUser() {
  const ids = { user: randomUUID(), food: randomUUID(), meal: randomUUID(), item: randomUUID() }
  await sql`insert into auth.users (id) values (${ids.user})`
  await db.insert(userProfiles).values({ id: ids.user })
  await db.insert(foods).values({
    id: ids.food,
    source: 'custom',
    ownerUserId: ids.user,
    name: 'Overnight oats',
    basisAmount: 1,
    basisUnit: 'serving',
    energyKcal: 352.5,
    proteinG: 12.125,
    carbohydrateG: 54,
    fatG: null,
    referenceAmount: 1,
    referenceUnit: 'serving',
  })
  await db.insert(meals).values({
    id: ids.meal,
    userId: ids.user,
    mealType: 'breakfast',
    eatenAt: new Date('2026-01-01T06:30:00Z'),
    timezone: 'America/Los_Angeles',
  })
  await db.insert(mealItems).values({
    id: ids.item,
    mealId: ids.meal,
    foodId: ids.food,
    description: 'Overnight oats',
    quantity: 1,
    unit: 'serving',
    energyKcal: 352.5,
    proteinG: 12.125,
    carbohydrateG: 54,
    fatG: null,
    nutritionSource: 'catalog',
  })
  return ids
}

/** Fixture: a valid food shaped like a USDA record; each constraint test breaks one rule. */
function providerFood(overrides: Partial<NewFood> = {}): NewFood {
  return {
    source: 'usda',
    externalId: randomUUID(),
    name: 'Carrots, raw',
    basisAmount: 100,
    basisUnit: 'g',
    energyKcal: 41,
    proteinG: 0.93,
    carbohydrateG: 9.58,
    fatG: 0.24,
    referenceAmount: 100,
    referenceUnit: 'g',
    ...overrides,
  }
}

describe('migrations', () => {
  it('apply every committed migration once, and a re-run is a no-op', async () => {
    // The same table `drizzle-kit migrate` uses (`migrations` in drizzle.config.ts).
    const appliedHashes = async () =>
      (
        await sql<{ hash: string }[]>`select hash from drizzle.__drizzle_migrations order by id`
      ).map((row) => row.hash)
    // Journal order is checked without Docker in src/migrations.test.ts.
    const committedHashes = readMigrationFiles({ migrationsFolder }).map((file) => file.hash)

    expect(await appliedHashes()).toEqual(committedHashes)
    await migrate(db, { migrationsFolder })
    expect(await appliedHashes()).toEqual(committedHashes)
  })

  it('create the four tables in schema app with row level security, none in public', async () => {
    const tables = await sql`
      select n.nspname as schema, c.relname as table, c.relrowsecurity as rls
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in ('app', 'public')
      order by 1, 2`

    expect(tables).toEqual([
      { schema: 'app', table: 'foods', rls: true },
      { schema: 'app', table: 'meal_items', rls: true },
      { schema: 'app', table: 'meals', rls: true },
      { schema: 'app', table: 'user_profiles', rls: true },
    ])
  })

  it('give anon, authenticated and service_role no access to schema app', async () => {
    const access = await sql`
      select r.rolname as role,
        has_schema_privilege(r.oid, 'app', 'USAGE') as "schemaUsage",
        exists (
          select from pg_class c
          where c.relnamespace = 'app'::regnamespace and c.relkind = 'r'
            and has_table_privilege(r.oid, c.oid,
              'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
        ) as "tablePrivileges"
      from pg_roles r
      where r.rolname in ('anon', 'authenticated', 'service_role')
      order by r.rolname`

    expect(access).toEqual([
      { role: 'anon', schemaUsage: false, tablePrivileges: false },
      { role: 'authenticated', schemaUsage: false, tablePrivileges: false },
      { role: 'service_role', schemaUsage: false, tablePrivileges: false },
    ])
  })
})

describe('logged meals', () => {
  it('store a profile, custom food, meal and item, dated in the logging time zone', async () => {
    const ids = await logMealForNewUser()

    expect(await db.select().from(userProfiles).where(eq(userProfiles.id, ids.user))).toMatchObject(
      [{ timezone: 'UTC', displayName: null }],
    )
    // 06:30 UTC on Jan 1 is still Dec 31 in Los Angeles.
    expect(await db.select().from(meals).where(eq(meals.id, ids.meal))).toMatchObject([
      { localDate: '2025-12-31' },
    ])
    expect(await db.select().from(mealItems).where(eq(mealItems.id, ids.item))).toMatchObject([
      { foodId: ids.food, energyKcal: 352.5, proteinG: 12.125, fatG: null },
    ])
  })

  it('are deleted with the profile and custom foods when the auth user is deleted', async () => {
    const ids = await logMealForNewUser()

    await sql`delete from auth.users where id = ${ids.user}`

    expect(
      await sql`
        select
          (select count(*) from app.user_profiles where id = ${ids.user})::int as profiles,
          (select count(*) from app.foods where id = ${ids.food})::int as foods,
          (select count(*) from app.meals where id = ${ids.meal})::int as meals,
          (select count(*) from app.meal_items where id = ${ids.item})::int as items`,
    ).toEqual([{ profiles: 0, foods: 0, meals: 0, items: 0 }])
  })
})

describe('foods', () => {
  it.each([
    [
      'a custom food without an owner',
      { source: 'custom', externalId: null },
      'foods_custom_owner_check',
    ],
    ['a provider food without an external ID', { externalId: null }, 'foods_external_id_check'],
    [
      'a custom food with an external ID',
      { source: 'custom', ownerUserId: randomUUID() },
      'foods_external_id_check',
    ],
    ['a negative nutrient', { proteinG: -0.5 }, 'foods_nutrients_non_negative_check'],
  ] satisfies [string, Partial<NewFood>, string][])('reject %s', async (_case, overrides, name) => {
    await expect(db.insert(foods).values(providerFood(overrides))).rejects.toMatchObject({
      cause: { code: '23514', constraint_name: name },
    })
  })

  it('reject a second food with the same source and external ID', async () => {
    const food = providerFood()
    await db.insert(foods).values(food)

    await expect(db.insert(foods).values(food)).rejects.toMatchObject({
      cause: { code: '23505', constraint_name: 'foods_source_external_id_key' },
    })
  })

  it('store an unknown nutrient as NULL, not zero', async () => {
    const inserted = db
      .insert(foods)
      .values(providerFood({ energyKcal: null }))
      .returning({ energyKcal: foods.energyKcal })

    await expect(inserted).resolves.toEqual([{ energyKcal: null }])
  })
})
