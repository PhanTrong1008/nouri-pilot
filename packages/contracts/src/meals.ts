import { z } from 'zod'
import { MealTypeSchema, NutritionSourceSchema } from './nutrition'

/**
 * Input limits for logging meals. The schemas below and the web form's constraint attributes
 * (maxLength, min, max) both read them, so the two cannot drift. Every numeric cap stays inside its
 * column after Postgres rounds to the column's scale: quantity numeric(10,3), energy numeric(9,2),
 * macronutrients numeric(9,3).
 */
export const MEAL_LIMITS = {
  /** The MealDraft text limit in services/ai, so a confirmed AI draft always fits. */
  descriptionLength: 200,
  unitLength: 32,
  /** The MealDraft item limit. */
  itemsPerMeal: 30,
  /** The smallest quantity that numeric(10,3) keeps above 0 (CHECK quantity > 0). */
  minQuantity: 0.001,
  maxQuantity: 1_000_000,
  maxEnergyKcal: 1_000_000,
  maxGrams: 100_000,
  /** A typo guard. It also keeps every date valid in Postgres, which has no year 0. */
  firstDate: '2000-01-01',
  lastDate: '2099-12-31',
} as const

/** Trimmed, non-blank, bounded text. Postgres text cannot hold NUL (22021), so it is a 400 here. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, { error: 'Must not be blank' })
    .max(max)
    .refine((value) => !value.includes('\u0000'), { error: 'Must not contain NUL characters' })

/** A local calendar day, YYYY-MM-DD: a real date (2026-02-30 fails) inside MEAL_LIMITS. */
export const LocalDateSchema = z.iso
  .date()
  .refine((date) => date >= MEAL_LIMITS.firstDate && date <= MEAL_LIMITS.lastDate, {
    error: `Expected a date from ${MEAL_LIMITS.firstDate} to ${MEAL_LIMITS.lastDate}`,
  })

/**
 * HH:MM on a 24-hour clock: Zod's own pattern for z.iso.time({ precision: -1 }). A plain regex,
 * because OpenAPI renders z.iso.time as `format: time`, which means HH:MM:SS with a UTC offset.
 */
const HH_MM = /^(?:[01]\d|2[0-3]):[0-5]\d$/

/** A wall-clock time, HH:MM on a 24-hour clock, as `<input type="time">` produces it. */
export const LocalTimeSchema = z.string().regex(HH_MM, { error: 'Expected a time as HH:MM' })

/**
 * An IANA time zone name: Area/Location (Europe/Berlin, America/Argentina/Buenos_Aires,
 * Etc/GMT+5), UTC or GMT, known to this runtime's Intl. Refused on purpose, because Postgres would
 * read them differently from the browser: UTC offsets such as +05:00 (Postgres reads them
 * as POSIX zones with the sign inverted), POSIX strings such as UTC+5, and single-word names such as
 * CET, which Postgres resolves as a fixed-offset abbreviation without summer time.
 */
export const TimeZoneSchema = z
  .string()
  .max(64)
  .regex(/^(?:UTC|GMT|[A-Za-z]+(?:\/[\w+-]+)+)$/, {
    error: 'Expected an IANA time zone name, such as Europe/Berlin',
  })
  .refine(isKnownTimeZone, { error: 'Unknown time zone' })

function isKnownTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }) // throws a RangeError for a zone it does not know
    return true
  } catch {
    return false
  }
}

/** Required and nullable: null means unknown, which is never the same as 0. */
const nutrient = (max: number) => z.number().min(0).max(max).nullable()

/**
 * One food as the user confirmed it: typed, or filled from a food search. The API stores it with
 * nutritionSource `user_entered`, because it cannot tell the two apart.
 */
export const MealItemInputSchema = z
  .object({
    description: text(MEAL_LIMITS.descriptionLength),
    quantity: z.number().min(MEAL_LIMITS.minQuantity).max(MEAL_LIMITS.maxQuantity),
    /** Free text, such as g, cup or slice. */
    unit: text(MEAL_LIMITS.unitLength),
    /** Totals for the quantity eaten, not per 100 g. */
    energyKcal: nutrient(MEAL_LIMITS.maxEnergyKcal),
    proteinG: nutrient(MEAL_LIMITS.maxGrams),
    carbohydrateG: nutrient(MEAL_LIMITS.maxGrams),
    fatG: nutrient(MEAL_LIMITS.maxGrams),
  })
  .meta({
    id: 'MealItemInput',
    description:
      'One food as entered. Nutrients are totals for the quantity eaten; null means unknown, never 0.',
  })

/** Body of POST /api/v1/meals: a meal and its complete item list. */
export const MealInputSchema = z
  .object({
    mealType: MealTypeSchema,
    /** Wall-clock date and time in `timezone`. Postgres derives the instant from them. */
    localDate: LocalDateSchema,
    localTime: LocalTimeSchema,
    timezone: TimeZoneSchema,
    /** In display order. */
    items: z.array(MealItemInputSchema).min(1).max(MEAL_LIMITS.itemsPerMeal),
  })
  .meta({
    id: 'MealInput',
    description:
      'A meal and its complete item list. The time is the wall clock in `timezone`; the API derives the instant, so clients never convert between zones.',
  })

/** Opaque: compared, never parsed. The character set keeps NUL and whitespace out of SQL parameters. */
const MealVersionSchema = z
  .string()
  .max(64)
  .regex(/^[\w.:+-]+$/)

/** Body of PUT /api/v1/meals/{mealId}: the meal's complete new state and the version it was edited from. */
export const MealReplaceSchema = MealInputSchema.extend({
  /**
   * `Meal.version` as read when editing began. When the meal has changed since, the API answers
   * 409 conflict and writes nothing, so a stale editor never deletes items it did not see.
   */
  version: MealVersionSchema,
}).meta({
  id: 'MealReplace',
  description:
    "The meal's complete new state, replacing its fields and its whole item list, plus the version it was edited from.",
})

// Response schemas are deliberately loose (no caps, no trimming): tightening an input rule later
// must never make stored rows fail response validation in the web app.
export const MealItemSchema = z
  .object({
    id: z.uuid(),
    description: z.string(),
    quantity: z.number(),
    unit: z.string(),
    energyKcal: z.number().nullable(),
    proteinG: z.number().nullable(),
    carbohydrateG: z.number().nullable(),
    fatG: z.number().nullable(),
    nutritionSource: NutritionSourceSchema,
  })
  .meta({ id: 'MealItem' })

export const MealSchema = z
  .object({
    id: z.uuid(),
    mealType: MealTypeSchema,
    /** The instant, in UTC. */
    eatenAt: z.iso.datetime(),
    /** The IANA zone the meal was logged in. */
    timezone: z.string(),
    /** eatenAt on the wall clock in `timezone`; localDate is the day whose totals include the meal. */
    localDate: z.iso.date(),
    localTime: z.string().regex(HH_MM),
    /** Changes on every write. Send it back unchanged in PUT. */
    version: z.string(),
    /** In the order they were entered. */
    items: z.array(MealItemSchema),
  })
  .meta({ id: 'Meal' })

export const NutrientTotalSchema = z
  .object({
    /** The sum of the known values. */
    sum: z.number(),
    /** Items whose value is unknown and therefore left out of `sum`. */
    unknownItems: z.int().min(0),
  })
  .meta({
    id: 'NutrientTotal',
    description:
      'One nutrient over a day. Unknown values are counted, never added as 0: while unknownItems is above 0, sum is a lower bound.',
  })

export const NutritionTotalsSchema = z
  .object({
    energyKcal: NutrientTotalSchema,
    proteinG: NutrientTotalSchema,
    carbohydrateG: NutrientTotalSchema,
    fatG: NutrientTotalSchema,
  })
  .meta({ id: 'NutritionTotals' })

// Query and path schemas carry no id: OpenAPI renders them as parameters, not components.
/** GET /api/v1/meals?date=: the meals whose localDate is `date`. */
export const MealListQuerySchema = z.object({ date: LocalDateSchema })
export const MealParamsSchema = z.object({ mealId: z.uuid() })

export const MealListResponseSchema = z
  .object({
    date: z.iso.date(),
    /** Ordered by eatenAt, then id. */
    meals: z.array(MealSchema),
    totals: NutritionTotalsSchema,
  })
  .meta({ id: 'MealListResponse' })

export type MealItemInput = z.infer<typeof MealItemInputSchema>
export type MealInput = z.infer<typeof MealInputSchema>
export type MealReplace = z.infer<typeof MealReplaceSchema>
export type MealItem = z.infer<typeof MealItemSchema>
export type Meal = z.infer<typeof MealSchema>
export type NutrientTotal = z.infer<typeof NutrientTotalSchema>
export type NutritionTotals = z.infer<typeof NutritionTotalsSchema>
export type MealListResponse = z.infer<typeof MealListResponseSchema>
