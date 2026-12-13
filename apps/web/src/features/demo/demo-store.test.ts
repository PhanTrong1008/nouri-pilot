import {
  type BodyMeasurementInput,
  BodyMeasurementInputSchema,
  BodyMeasurementSchema,
  FOOD_SEARCH_LIMITS,
  FoodSearchResultSchema,
  type GoalsInput,
  GoalsInputSchema,
  type MealInput,
  type MealItemInput,
} from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import {
  DEMO_FOODS,
  DEMO_GOALS,
  demoMeasurements,
  demoTracking,
} from '@/features/demo/demo-fixtures'
import { createDemoStore, searchDemoFoods } from '@/features/demo/demo-store'
import { browserTimeZone, localDateOf, shiftDate } from '@/features/meals/meal-values'

const today = '2026-12-07'
/** The sample has nothing after today, so writes land on a blank day. */
const tomorrow = '2026-12-08'

/** A food whose nutrients are unknown unless `known` gives them. */
const food = (known: Partial<MealItemInput> = {}): MealItemInput => ({
  description: 'Rice',
  quantity: 150,
  unit: 'g',
  energyKcal: null,
  proteinG: null,
  carbohydrateG: null,
  fatG: null,
  ...known,
})

const lunch = (items: MealItemInput[]): MealInput => ({
  mealType: 'lunch',
  localDate: tomorrow,
  localTime: '12:30',
  timezone: browserTimeZone(),
  items,
})

const mealTypes = (date: string, store = createDemoStore(today)) =>
  store.list(date).meals.map((meal) => meal.mealType)

describe('createDemoStore', () => {
  it('seeds today without dinner yet and leaves yesterday empty', () => {
    const zero = { sum: 0, unknownItems: 0 }

    expect(mealTypes(today)).toEqual(['breakfast', 'lunch', 'snack'])
    expect(createDemoStore(today).list('2026-12-06')).toEqual({
      date: '2026-12-06',
      meals: [],
      totals: { energyKcal: zero, proteinG: zero, carbohydrateG: zero, fatG: zero },
    })
  })

  it('seeds full days back to 13 days ago, one over the goal and one with an unknown energy', () => {
    const store = createDemoStore(today)
    const fullDays = Array.from({ length: 12 }, (_, index) =>
      store.list(shiftDate(today, -2 - index)),
    )

    for (const day of fullDays) {
      expect(new Set(day.meals.map((meal) => meal.mealType))).toEqual(
        new Set(['breakfast', 'lunch', 'dinner', 'snack']),
      )
    }
    // Infinity if the demo had no calorie goal, so the check would fail instead of passing.
    const goalKcal = DEMO_GOALS.energyKcal ?? Number.POSITIVE_INFINITY
    expect(fullDays.some((day) => day.totals.energyKcal.sum > goalKcal)).toBe(true)
    expect(fullDays.some((day) => day.totals.energyKcal.unknownItems > 0)).toBe(true)
    expect(mealTypes(shiftDate(today, -14), store)).toEqual([])
    expect(mealTypes(tomorrow, store)).toEqual([])
  })

  // The rule of totalNutrition in services/api/src/lib/meal-rules.ts.
  it('totals each nutrient, counting unknown values instead of adding them as 0', () => {
    const store = createDemoStore(today)
    store.create(lunch([food({ energyKcal: 0.1, proteinG: 5 }), food({ energyKcal: 0.2 }), food()]))

    expect(store.list(tomorrow).totals).toEqual({
      energyKcal: { sum: 0.3, unknownItems: 1 },
      proteinG: { sum: 5, unknownItems: 2 },
      carbohydrateG: { sum: 0, unknownItems: 3 },
      fatG: { sum: 0, unknownItems: 3 },
    })
  })

  it('creates, replaces and removes meals, listed by time', () => {
    const store = createDemoStore(today)
    const created = store.create(
      lunch([food({ description: '  Rice ' }), food({ description: 'Beans' })]),
    )
    const breakfast = store.create({
      ...lunch([food()]),
      mealType: 'breakfast',
      localTime: '07:05',
    })

    // Trimmed like the API stores it, in entry order, as user input.
    expect(created.items.map((item) => [item.description, item.nutritionSource])).toEqual([
      ['Rice', 'user_entered'],
      ['Beans', 'user_entered'],
    ])
    expect(store.list(tomorrow).meals).toEqual([breakfast, created])

    const replaced = store.replace(created.id, {
      ...lunch([food({ description: 'Pasta' })]),
      mealType: 'dinner',
      version: created.version,
    })
    expect(replaced).toMatchObject({ id: created.id, mealType: 'dinner' })
    expect(replaced.version).not.toBe(created.version)
    expect(store.list(tomorrow).meals).toEqual([breakfast, replaced])

    store.remove(created.id)
    expect(store.list(tomorrow).meals).toEqual([breakfast])
  })

  it('refuses a stale version with the API conflict and writes nothing', () => {
    const store = createDemoStore(today)
    const opened = store.create(lunch([food()]))
    store.replace(opened.id, {
      ...lunch([food({ description: 'Pasta' })]),
      version: opened.version,
    })

    expect(() =>
      store.replace(opened.id, {
        ...lunch([food({ description: 'Soup' })]),
        version: opened.version,
      }),
    ).toThrow(
      expect.objectContaining({
        name: 'ApiRequestError',
        code: 'conflict',
        status: 409,
        message:
          'This meal has changed since you opened it. Open it again to see the latest version, then repeat your edit.',
      }),
    )
    expect(store.list(tomorrow).meals[0]?.items.map((item) => item.description)).toEqual(['Pasta'])
  })

  it('answers a missing meal with the API not found', () => {
    const store = createDemoStore(today)
    const missing = crypto.randomUUID()
    const notFound = expect.objectContaining({
      name: 'ApiRequestError',
      code: 'not_found',
      status: 404,
      message: 'Meal not found',
    })

    expect(() => store.replace(missing, { ...lunch([food()]), version: '1' })).toThrow(notFound)
    expect(() => store.remove(missing)).toThrow(notFound)
  })

  it('refuses an invalid meal like the API', () => {
    expect(() => createDemoStore(today).create(lunch([]))).toThrow(
      expect.objectContaining({ code: 'validation_failed', status: 400 }),
    )
  })

  it('hands out copies, so callers can never change the store', () => {
    const store = createDemoStore(today)
    const rice = food({ description: 'Rice' })
    const created = store.create(lunch([rice]))
    const stored = structuredClone(created)

    rice.description = 'Changed input'
    created.items = []
    store.list(tomorrow).meals.pop()

    expect(store.list(tomorrow).meals).toEqual([stored])
  })
})

/**
 * The API's 400 for an invalid body ('json') or path ('param'): validationHook in
 * services/api/src/middleware/errors.ts.
 */
const invalidRequest = (target: 'json' | 'param') =>
  expect.objectContaining({
    name: 'ApiRequestError',
    code: 'validation_failed',
    status: 400,
    message: `Invalid request ${target}`,
  })

describe('goals and saveGoals', () => {
  const { fatG: _fat, ...withoutFat } = DEMO_GOALS

  it('starts with the demo goals', () => {
    const goals = createDemoStore(today).goals()

    expect(goals).toEqual(DEMO_GOALS)
    // A copy: a change to it must never reach the fixture every store starts from.
    expect(goals).not.toBe(DEMO_GOALS)
  })

  it('replaces every goal, so a goal sent as null is cleared', () => {
    const store = createDemoStore(today)
    const next: GoalsInput = {
      energyKcal: 1800,
      proteinG: null,
      carbohydrateG: 200,
      fatG: null,
      weightKg: 68.5,
    }

    expect(store.saveGoals(next)).toEqual(next)
    expect(store.goals()).toEqual(next)
  })

  it.each([
    // No goal is null, never 0.
    ['a goal of 0', { ...DEMO_GOALS, energyKcal: 0 }],
    ['a fraction of a whole-number goal', { ...DEMO_GOALS, proteinG: 120.5 }],
    // A save replaces every goal, so the ones kept are sent too.
    ['a goal left out', withoutFat],
  ])('refuses %s like the API and keeps the goals', (_case, input) => {
    const store = createDemoStore(today)

    expect(() => store.saveGoals(input as GoalsInput)).toThrow(invalidRequest('json'))
    expect(store.goals()).toEqual(DEMO_GOALS)
  })

  it('hands out copies, so callers can never change the goals', () => {
    const store = createDemoStore(today)
    const input = { ...DEMO_GOALS, energyKcal: 1800 }
    const saved = store.saveGoals(input)
    const stored = structuredClone(saved)

    input.proteinG = 1
    saved.carbohydrateG = 1
    store.goals().fatG = 1

    expect(store.goals()).toEqual(stored)
  })
})

const notMeasured: BodyMeasurementInput = {
  weightKg: null,
  heightCm: null,
  bodyFatPercent: null,
  bustCm: null,
  waistCm: null,
  hipsCm: null,
}

/** The sample has no check-in yesterday, so one saved there is new. */
const yesterday = shiftDate(today, -1)

describe('measurements, saveMeasurement and removeMeasurement', () => {
  it('starts with the sample check-ins, newest first', () => {
    const { measurements } = createDemoStore(today).measurements()
    const dates = measurements.map(({ date }) => date)

    expect(measurements).toEqual(demoMeasurements(today))
    expect(dates).toEqual(dates.toSorted().reverse())
  })

  it('creates, replaces and removes check-ins, listed newest first', () => {
    const store = createDemoStore(today)
    const created = store.saveMeasurement(yesterday, {
      ...notMeasured,
      weightKg: 72.5,
      waistCm: 81,
    })

    expect(created).toEqual({ date: yesterday, ...notMeasured, weightKg: 72.5, waistCm: 81 })
    expect(store.measurements().measurements.slice(0, 3)).toEqual([
      expect.objectContaining({ date: today }),
      created,
      expect.objectContaining({ date: shiftDate(today, -2) }),
    ])

    // Like the API's PUT, a save replaces every value of the day: one sent as null is cleared.
    const replaced = store.saveMeasurement(yesterday, { ...notMeasured, hipsCm: 100 })
    expect(replaced).toEqual({ date: yesterday, ...notMeasured, hipsCm: 100 })
    expect(store.measurements().measurements[1]).toEqual(replaced)

    store.removeMeasurement(yesterday)
    expect(store.measurements()).toEqual({ measurements: demoMeasurements(today) })
  })

  it('answers a day without a check-in with the API not found', () => {
    const store = createDemoStore(today)
    const notFound = expect.objectContaining({
      name: 'ApiRequestError',
      code: 'not_found',
      status: 404,
      message: 'No body measurement on this date',
    })

    store.removeMeasurement(today)

    expect(() => store.removeMeasurement(today)).toThrow(notFound)
    expect(() => store.removeMeasurement(yesterday)).toThrow(notFound)
  })

  it('refuses a check-in without a value like the API and writes nothing', () => {
    const store = createDemoStore(today)

    expect(() => store.saveMeasurement(yesterday, notMeasured)).toThrow(invalidRequest('json'))
    expect(store.measurements()).toEqual({ measurements: demoMeasurements(today) })
  })

  it.each(['2026-02-30', '1999-12-31'])('refuses the day %s like the API', (date) => {
    const store = createDemoStore(today)

    expect(() => store.saveMeasurement(date, { ...notMeasured, weightKg: 72.5 })).toThrow(
      invalidRequest('param'),
    )
    expect(() => store.removeMeasurement(date)).toThrow(invalidRequest('param'))
    expect(store.measurements()).toEqual({ measurements: demoMeasurements(today) })
  })

  it('hands out copies, so callers can never change the check-ins', () => {
    const store = createDemoStore(today)
    const input = { ...notMeasured, weightKg: 72.5 }
    const saved = store.saveMeasurement(yesterday, input)
    const listed = store.measurements()
    const stored = structuredClone(listed)

    input.weightKg = 1
    saved.weightKg = 1
    for (const entry of listed.measurements) entry.weightKg = 1
    listed.measurements.pop()

    expect(store.measurements()).toEqual(stored)
  })
})

describe('DEMO_GOALS and demoMeasurements', () => {
  it('saves goals the API contract accepts', () => {
    expect(GoalsInputSchema.parse(DEMO_GOALS)).toEqual(DEMO_GOALS)
  })

  it('saves only check-ins the API contract accepts', () => {
    for (const entry of demoMeasurements(today)) {
      const { date: _date, ...values } = entry
      expect(BodyMeasurementSchema.parse(entry)).toEqual(entry)
      expect(BodyMeasurementInputSchema.parse(values)).toEqual(values)
    }
  })

  // The overview then shows yesterday's weight carried forward, with the day it was weighed.
  it('leaves yesterday without a check-in, and weighs two days ago', () => {
    const { measurements } = createDemoStore(today).measurements()
    const twoDaysAgo = measurements.find(({ date }) => date === shiftDate(today, -2))

    expect(measurements.map(({ date }) => date)).not.toContain(yesterday)
    expect(twoDaysAgo?.weightKg).toBeTypeOf('number')
  })
})

describe('searchDemoFoods', () => {
  const ids = (query: string) => searchDemoFoods(query).foods.map((food) => food.externalId)

  it('finds the foods whose name holds every typed word, in fixture order', () => {
    expect(ids('apple')).toEqual(['2709215', '2709196', '2709294'])
    expect(ids('greek yogurt')).toEqual(['170903', '330137'])
    expect(ids('cola')).toEqual(['5449000054227'])
  })

  // searchDemoFoods has no cap of its own: it relies on this to list no more than the API would.
  it.each(['usda', 'open_food_facts'] as const)(
    'saves no more %s foods than the API lists per provider',
    (source) => {
      const saved = DEMO_FOODS.filter((food) => food.source === source)
      expect(saved.length).toBeLessThanOrEqual(FOOD_SEARCH_LIMITS.results)
    },
  )

  it('has Open Food Facts products with their brand and photo, after the USDA foods', () => {
    const [oatMilk, ...others] = searchDemoFoods('oat milk').foods

    expect(others).toEqual([])
    expect(oatMilk).toMatchObject({
      source: 'open_food_facts',
      externalId: '0052603043205',
      brand: 'Pacific Foods',
      imageUrl: expect.stringMatching(/^https:\/\/images\.openfoodfacts\.org\/images\/products\//),
      basis: { amount: 100, unit: 'ml' },
    })
    const sources = DEMO_FOODS.map((food) => food.source)
    expect(sources.indexOf('open_food_facts')).toBe(sources.lastIndexOf('usda') + 1)
  })

  it('ignores case and keeps an unknown value unknown', () => {
    const { foods } = searchDemoFoods('CHICKEN breast')

    expect(foods.map((food) => food.externalId)).toEqual(['2646170', '2727569', '2759004'])
    expect(foods[1]?.nutrients.carbohydrateG).toBeNull()
  })

  it.each(['pineapple', '()'])('answers %j with no foods, like the API', (query) => {
    expect(searchDemoFoods(query)).toEqual({ configured: true, foods: [] })
  })

  it('saves only foods the API contract accepts', () => {
    for (const food of DEMO_FOODS) expect(FoodSearchResultSchema.parse(food)).toEqual(food)
  })

  it('hands out copies, so callers can never change the saved foods', () => {
    const first = searchDemoFoods('apple')
    if (first.foods[0]) first.foods[0].nutrients.energyKcal = 0
    first.foods.pop()

    expect(searchDemoFoods('apple').foods).toEqual(DEMO_FOODS.slice(0, 3))
    expect(DEMO_FOODS[0]?.nutrients.energyKcal).toBe(61)
  })
})

describe('demoTracking', () => {
  it('has a sample for today', () => {
    const tracking = demoTracking(localDateOf(new Date()))

    expect(tracking).toMatchObject({ metrics: { waterGoalMl: 2000, stepsGoal: 8000 } })
    expect(tracking.activity?.length).toBeGreaterThan(0)
  })

  it('records nothing, but never null, on days without a sample', () => {
    const nothing = {
      metrics: { waterMl: 0, waterGoalMl: 2000, steps: 0, stepsGoal: 8000 },
      activity: [],
    }
    const now = localDateOf(new Date())

    expect(demoTracking(shiftDate(now, 1))).toEqual(nothing)
    expect(demoTracking(shiftDate(now, -14))).toEqual(nothing)
  })
})
