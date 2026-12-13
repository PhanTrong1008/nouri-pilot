import {
  type BodyMeasurement,
  type BodyMeasurementInput,
  BodyMeasurementInputSchema,
  type BodyMeasurementListResponse,
  BodyMeasurementParamsSchema,
  type FoodSearchResponse,
  type Goals,
  type GoalsInput,
  GoalsInputSchema,
  type Meal,
  type MealInput,
  MealInputSchema,
  type MealListResponse,
  type MealReplace,
  MealReplaceSchema,
} from '@nouri-pilot/contracts'
import type { z } from 'zod'
import { DEMO_FOODS, DEMO_GOALS, demoMeals, demoMeasurements } from '@/features/demo/demo-fixtures'
import { browserTimeZone, localDateOf, totalNutrition } from '@/features/meals/meal-values'
import { ApiRequestError } from '@/lib/api-client'

/**
 * The demo's meals, goals and body measurements, in this tab's memory only. It answers like the
 * API, totals included.
 */
export type DemoStore = {
  list: (date: string) => MealListResponse
  create: (input: MealInput) => Meal
  replace: (mealId: string, input: MealReplace) => Meal
  remove: (mealId: string) => void
  goals: () => Goals
  saveGoals: (input: GoalsInput) => Goals
  measurements: () => BodyMeasurementListResponse
  saveMeasurement: (date: string, input: BodyMeasurementInput) => BodyMeasurement
  removeMeasurement: (date: string) => void
}

let tabStore: DemoStore | undefined

/** The tab's one demo store, seeded on first use with today on this device. A reload resets it. */
export function demoStore(): DemoStore {
  tabStore ??= createDemoStore(localDateOf(new Date()))
  return tabStore
}

/**
 * A store seeded with the sample meals, goals and check-ins around `today`. It mirrors the API's
 * routes: the same validation, ordering, totals, version check and errors, so the demo behaves like
 * an account. Values keep the precision they were sent with, where Postgres rounds them to their
 * column's scale; only a reopened edit form shows the difference.
 */
export function createDemoStore(today: string): DemoStore {
  const meals = new Map<string, Meal>()
  let writes = 0
  let goals: Goals = DEMO_GOALS
  // Keyed by day, like the API's primary key (user, day): one check-in per day.
  const measurements = new Map(demoMeasurements(today).map((entry) => [entry.date, entry]))

  function write(id: string, input: MealInput): Meal {
    writes += 1
    const meal: Meal = {
      id,
      mealType: input.mealType,
      // shortcut: the wall clock is read in this device's zone, so the instant is exact only for
      // meals in this browser's zone, which every demo meal uses (seeded and logged with
      // browserTimeZone()). Convert through the meal's own zone if the demo ever stores others.
      eatenAt: new Date(`${input.localDate}T${input.localTime}`).toISOString(),
      timezone: input.timezone,
      localDate: input.localDate,
      localTime: input.localTime,
      // A new value on every write, like the API's updated_at version, so a stale edit is caught.
      version: String(writes),
      // New ids on every write, items in entry order, like itemRows in meal-write.ts.
      items: input.items.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        nutritionSource: 'user_entered',
      })),
    }
    meals.set(id, meal)
    return structuredClone(meal)
  }

  const store: DemoStore = {
    list(date) {
      const day = [...meals.values()]
        .filter((meal) => meal.localDate === date)
        .sort((a, b) => a.localTime.localeCompare(b.localTime) || a.id.localeCompare(b.id))
      // Copies, so a caller can never change the store's meals.
      return structuredClone({
        date,
        meals: day,
        totals: totalNutrition(day.flatMap((meal) => meal.items)),
      })
    },
    create: (input) => write(crypto.randomUUID(), valid(MealInputSchema, input)),
    replace(mealId, input) {
      const { version, ...next } = valid(MealReplaceSchema, input)
      const current = meals.get(mealId)
      if (!current) throw mealNotFound()
      if (current.version !== version) throw mealChanged()
      return write(mealId, next)
    },
    remove(mealId) {
      // Like the API's DELETE, no version check (see the shortcut on deleteMeal in meal-write.ts).
      if (!meals.delete(mealId)) throw mealNotFound()
    },
    goals: () => structuredClone(goals),
    saveGoals(input) {
      // Replaces every goal, like PUT /api/v1/goals.
      goals = valid(GoalsInputSchema, input)
      return structuredClone(goals)
    },
    measurements: () =>
      structuredClone({
        measurements: [...measurements.values()].sort((a, b) => b.date.localeCompare(a.date)),
      }),
    saveMeasurement(date, input) {
      const { date: day } = valid(BodyMeasurementParamsSchema, { date }, 'param')
      const entry = { date: day, ...valid(BodyMeasurementInputSchema, input) }
      measurements.set(day, entry)
      return structuredClone(entry)
    },
    removeMeasurement(date) {
      valid(BodyMeasurementParamsSchema, { date }, 'param')
      if (!measurements.delete(date)) {
        throw new ApiRequestError({
          code: 'not_found',
          status: 404,
          message: 'No body measurement on this date',
        })
      }
    },
  }

  for (const input of demoMeals(today, browserTimeZone())) store.create(input)
  return store
}

/**
 * The demo's food search, answered like GET /api/v1/foods/search from the saved foods: every typed
 * word in the name, case ignored, as copies. Never the network. No cap: the API's is per provider,
 * and the demo saves no more foods than that for each (a test checks).
 * Words match inside longer words ("chick"), which is more forgiving than USDA; fine for a demo.
 */
export function searchDemoFoods(query: string): FoodSearchResponse {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  // No words finds nothing, like the API's search text with nothing left after sanitizing.
  const foods = words.length
    ? DEMO_FOODS.filter((food) => {
        const name = food.name.toLowerCase()
        return words.every((word) => name.includes(word))
      })
    : []
  return structuredClone({ configured: true, foods })
}

/**
 * The parsed body or path values (trimmed, like the API stores them), or the API's 400 for invalid
 * ones: the validationHook in services/api/src/middleware/errors.ts.
 */
function valid<T>(schema: z.ZodType<T>, input: unknown, target: 'json' | 'param' = 'json'): T {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new ApiRequestError({
      code: 'validation_failed',
      status: 400,
      message: `Invalid request ${target}`,
    })
  }
  return result.data
}

// The API's errors, from services/api/src/lib/meal-write.ts.
const mealNotFound = () =>
  new ApiRequestError({ code: 'not_found', status: 404, message: 'Meal not found' })

const mealChanged = () =>
  new ApiRequestError({
    code: 'conflict',
    status: 409,
    message:
      'This meal has changed since you opened it. Open it again to see the latest version, then repeat your edit.',
  })
