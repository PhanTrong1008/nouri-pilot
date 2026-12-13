import {
  FoodSourceSchema,
  MealTypeSchema,
  NutrientBasisUnitSchema,
  NutritionSourceSchema,
} from '@nouri-pilot/contracts'
import { sql } from 'drizzle-orm'
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
// Imported only for foreign keys. Supabase Auth owns the auth schema; exporting authUsers from this
// file would make drizzle-kit emit CREATE TABLE auth.users.
import { authUsers } from 'drizzle-orm/supabase'

/**
 * All application tables live in `app`, never in `public`, so the Supabase Data API never serves
 * them. Exported because drizzle-kit only emits CREATE SCHEMA for exported schemas.
 */
export const app = pgSchema('app')

/** drizzle-kit schema-qualifies only array-form enums, and zod types `options` as a plain array. */
function enumValues<T extends string>([first, ...rest]: readonly T[]): [T, ...T[]] {
  if (first === undefined) throw new Error('A database enum needs at least one value')
  return [first, ...rest]
}

// Values come from @nouri-pilot/contracts: the database and the API share one source of truth.
export const foodSource = app.enum('food_source', enumValues(FoodSourceSchema.options))
export const nutrientBasisUnit = app.enum(
  'nutrient_basis_unit',
  enumValues(NutrientBasisUnitSchema.options),
)
export const mealType = app.enum('meal_type', enumValues(MealTypeSchema.options))
export const nutritionSource = app.enum(
  'nutrition_source',
  enumValues(NutritionSourceSchema.options),
)

// Unknown nutrients are NULL, never 0. A CHECK fails only when its expression is false, so the
// combined checks below pass NULL (unknown or absent) values and reject any present bad value.
const kcal = (name: string) => numeric(name, { precision: 9, scale: 2, mode: 'number' })
const grams = (name: string) => numeric(name, { precision: 9, scale: 3, mode: 'number' })
const amount = (name: string) => numeric(name, { precision: 10, scale: 3, mode: 'number' })
/** A body measurement or a weight goal: kg, cm or percent, at most 999.99. */
const bodyValue = (name: string) => numeric(name, { precision: 5, scale: 2, mode: 'number' })

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  // shortcut: $onUpdate runs in Drizzle, not in the database, so only Drizzle writes maintain
  // updated_at. Add a BEFORE UPDATE trigger if anything else ever writes these tables.
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}

/**
 * One row per Supabase Auth identity (1:1). Hono creates it in the transaction of the user's first
 * write: logging a meal or a body measurement (`INSERT ... ON CONFLICT DO NOTHING`), or saving goals
 * (an upsert). There is no trigger on auth.users, so a user who has written nothing has no row.
 */
export const userProfiles = app
  .table(
    'user_profiles',
    {
      id: uuid()
        .primaryKey()
        .references(() => authUsers.id, { onDelete: 'cascade' }),
      displayName: text('display_name'),
      /** IANA zone name, reserved for profile settings and not read yet; each meal stores its own. */
      timezone: text().notNull().default('UTC'),
      // The user's goals, NULL when not set: whole kcal and grams per day, and a target weight.
      // shortcut: one current set judges every day, past ones included. Goals with a
      // start date, in their own table, would keep each day's goal.
      energyGoalKcal: integer('energy_goal_kcal'),
      proteinGoalG: integer('protein_goal_g'),
      carbohydrateGoalG: integer('carbohydrate_goal_g'),
      fatGoalG: integer('fat_goal_g'),
      weightGoalKg: bodyValue('weight_goal_kg'),
      ...timestamps,
    },
    (t) => [
      check(
        'user_profiles_goals_positive_check',
        sql`${t.energyGoalKcal} > 0 AND ${t.proteinGoalG} > 0 AND ${t.carbohydrateGoalG} > 0 AND ${t.fatGoalG} > 0 AND ${t.weightGoalKg} > 0`,
      ),
    ],
  )
  .enableRLS()

/**
 * Provider foods (USDA, Open Food Facts) and user-owned custom foods. The columns map 1:1 onto
 * NormalizedFood in packages/nutrition, all but its `category`, which search maps per request and
 * nothing stores yet: nutrients are per basis (100 g, 100 ml or 1 serving), and reference_* keeps the
 * provider's original reference quantity.
 */
export const foods = app
  .table(
    'foods',
    {
      id: uuid().primaryKey().defaultRandom(),
      source: foodSource().notNull(),
      externalId: text('external_id'),
      ownerUserId: uuid('owner_user_id').references(() => userProfiles.id, {
        onDelete: 'cascade',
      }),
      name: text().notNull(),
      brand: text(),
      preparation: text(),
      basisAmount: amount('basis_amount').notNull(),
      basisUnit: nutrientBasisUnit('basis_unit').notNull(),
      energyKcal: kcal('energy_kcal'),
      proteinG: grams('protein_g'),
      carbohydrateG: grams('carbohydrate_g'),
      fatG: grams('fat_g'),
      referenceAmount: amount('reference_amount').notNull(),
      referenceUnit: text('reference_unit').notNull(),
      servingAmount: amount('serving_amount'),
      servingUnit: text('serving_unit'),
      servingGramWeight: amount('serving_gram_weight'),
      servingLabel: text('serving_label'),
      ...timestamps,
    },
    (t) => [
      unique('foods_source_external_id_key').on(t.source, t.externalId),
      index('foods_owner_user_id_idx').on(t.ownerUserId),
      check(
        'foods_custom_owner_check',
        sql`(${t.source} = 'custom') = (${t.ownerUserId} IS NOT NULL)`,
      ),
      // Provider records always carry their external ID; custom foods never do (they are looked up
      // by UUID). Otherwise two users' custom foods could collide on the global unique key above.
      check('foods_external_id_check', sql`(${t.source} = 'custom') = (${t.externalId} IS NULL)`),
      check(
        'foods_amounts_positive_check',
        sql`${t.basisAmount} > 0 AND ${t.referenceAmount} > 0 AND ${t.servingAmount} > 0 AND ${t.servingGramWeight} > 0`,
      ),
      check(
        'foods_nutrients_non_negative_check',
        sql`${t.energyKcal} >= 0 AND ${t.proteinG} >= 0 AND ${t.carbohydrateG} >= 0 AND ${t.fatG} >= 0`,
      ),
    ],
  )
  .enableRLS()

/**
 * eaten_at is the instant; timezone is the IANA zone captured when the meal was logged. Daily
 * summaries group by local_date, the user's local calendar day at logging time, so history stays
 * stable when the user travels or changes their profile timezone.
 */
export const meals = app
  .table(
    'meals',
    {
      id: uuid().primaryKey().defaultRandom(),
      userId: uuid('user_id')
        .notNull()
        .references(() => userProfiles.id, { onDelete: 'cascade' }),
      mealType: mealType('meal_type').notNull(),
      eatenAt: timestamp('eaten_at', { withTimezone: true }).notNull(),
      timezone: text().notNull(),
      // `timestamptz AT TIME ZONE text` is immutable, so Postgres accepts it in a stored column.
      localDate: date('local_date', { mode: 'string' })
        .notNull()
        .generatedAlwaysAs(sql`(eaten_at AT TIME ZONE timezone)::date`),
      ...timestamps,
    },
    (t) => [index('meals_user_id_local_date_idx').on(t.userId, t.localDate)],
  )
  .enableRLS()

/**
 * A logged food with a nutrition SNAPSHOT: the item's own totals (NULL = unknown) and the food
 * name as logged. Catalog edits or deletions never rewrite historical totals.
 */
export const mealItems = app
  .table(
    'meal_items',
    {
      id: uuid().primaryKey().defaultRandom(),
      mealId: uuid('meal_id')
        .notNull()
        .references(() => meals.id, { onDelete: 'cascade' }),
      foodId: uuid('food_id').references(() => foods.id, { onDelete: 'set null' }),
      description: text().notNull(),
      quantity: amount('quantity').notNull(),
      unit: text().notNull(),
      gramWeight: amount('gram_weight'),
      energyKcal: kcal('energy_kcal'),
      proteinG: grams('protein_g'),
      carbohydrateG: grams('carbohydrate_g'),
      fatG: grams('fat_g'),
      nutritionSource: nutritionSource('nutrition_source').notNull(),
      ...timestamps,
    },
    (t) => [
      index('meal_items_meal_id_idx').on(t.mealId),
      index('meal_items_food_id_idx').on(t.foodId),
      check('meal_items_amounts_positive_check', sql`${t.quantity} > 0 AND ${t.gramWeight} > 0`),
      check(
        'meal_items_nutrients_non_negative_check',
        sql`${t.energyKcal} >= 0 AND ${t.proteinG} >= 0 AND ${t.carbohydrateG} >= 0 AND ${t.fatG} >= 0`,
      ),
    ],
  )
  .enableRLS()

/**
 * Body measurements on one day of the user's own calendar: one check-in per day, each value NULL
 * when it was not measured. A value missing on a day carries forward from the latest earlier one;
 * readers do that, the table only keeps what was measured.
 */
export const bodyMeasurements = app
  .table(
    'body_measurements',
    {
      userId: uuid('user_id')
        .notNull()
        .references(() => userProfiles.id, { onDelete: 'cascade' }),
      measuredOn: date('measured_on', { mode: 'string' }).notNull(),
      weightKg: bodyValue('weight_kg'),
      heightCm: bodyValue('height_cm'),
      bodyFatPercent: bodyValue('body_fat_percent'),
      bustCm: bodyValue('bust_cm'),
      waistCm: bodyValue('waist_cm'),
      hipsCm: bodyValue('hips_cm'),
      ...timestamps,
    },
    (t) => [
      // Leads with user_id, so it also serves the cascade from user_profiles.
      primaryKey({ name: 'body_measurements_pkey', columns: [t.userId, t.measuredOn] }),
      check(
        'body_measurements_values_positive_check',
        sql`${t.weightKg} > 0 AND ${t.heightCm} > 0 AND ${t.bodyFatPercent} > 0 AND ${t.bustCm} > 0 AND ${t.waistCm} > 0 AND ${t.hipsCm} > 0`,
      ),
      check(
        'body_measurements_any_value_check',
        sql`num_nonnulls(${t.weightKg}, ${t.heightCm}, ${t.bodyFatPercent}, ${t.bustCm}, ${t.waistCm}, ${t.hipsCm}) > 0`,
      ),
    ],
  )
  .enableRLS()
