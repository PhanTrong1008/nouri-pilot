import { describe, expect, it } from 'vitest'
import {
  LocalDateSchema,
  LocalTimeSchema,
  MealInputSchema,
  MealItemInputSchema,
  MealReplaceSchema,
  MealSchema,
  NutrientTotalSchema,
  TimeZoneSchema,
} from './meals'

// Limits are written out instead of read from MEAL_LIMITS, so changing a public limit fails here.

const item = {
  description: 'Rice',
  quantity: 150,
  unit: 'g',
  energyKcal: 195,
  proteinG: 4.05,
  carbohydrateG: 42.3,
  fatG: 0.45,
}

const meal = {
  mealType: 'lunch',
  localDate: '2026-12-05',
  localTime: '12:30',
  timezone: 'Europe/Berlin',
  items: [item],
}

describe('LocalDateSchema', () => {
  it.each(['2026-12-05', '2000-01-01', '2099-12-31', '2028-02-29'])('accepts %s', (date) => {
    expect(LocalDateSchema.parse(date)).toBe(date)
  })

  it.each([
    ['an impossible date', '2026-02-30'],
    ['February 29 outside a leap year', '2027-02-29'],
    ['the day before the range', '1999-12-31'],
    ['the day after the range', '2100-01-01'],
    ['year 0', '0000-01-01'],
    ['a date without zero padding', '2026-1-5'],
    ['a date with a time', '2026-12-05T00:00'],
    ['an empty string', ''],
  ])('rejects %s: %j', (_case, date) => {
    expect(LocalDateSchema.safeParse(date).success).toBe(false)
  })
})

describe('LocalTimeSchema', () => {
  it.each(['00:00', '07:05', '23:59'])('accepts %s', (time) => {
    expect(LocalTimeSchema.parse(time)).toBe(time)
  })

  it.each(['24:00', '7:05', '12:60', '12:30:00', '12:30Z'])('rejects %s', (time) => {
    expect(LocalTimeSchema.safeParse(time).success).toBe(false)
  })
})

describe('TimeZoneSchema', () => {
  it.each([
    'Europe/Berlin',
    'America/Argentina/Buenos_Aires',
    'America/Port-au-Prince',
    'Etc/GMT+5',
    'UTC',
    'GMT',
  ])('accepts %s', (zone) => {
    expect(TimeZoneSchema.parse(zone)).toBe(zone)
  })

  it('accepts every zone in Intl.supportedValuesOf, so the pattern never refuses a real zone', () => {
    const zones = Intl.supportedValuesOf('timeZone')
    const refused = zones.filter((zone) => !TimeZoneSchema.safeParse(zone).success)

    expect(zones.length).toBeGreaterThan(0)
    expect(refused).toEqual([])
  })

  // The expected issue names the rule that refuses each value: current runtimes' Intl accepts
  // +05:00, CET and EST, so only the pattern keeps them out.
  it.each([
    ['+05:00', 'invalid_format'],
    ['UTC+5', 'invalid_format'],
    ['CET', 'invalid_format'],
    ['EST', 'invalid_format'],
    ['Mars/Phobos', 'custom'],
    ['Europe/Berlin ', 'invalid_format'],
    ['', 'invalid_format'],
    [`Europe/${'A'.repeat(58)}`, 'too_big'],
  ])('rejects %j with %s', (zone, code) => {
    const issues = TimeZoneSchema.safeParse(zone).error?.issues ?? []

    expect(issues.map((issue) => issue.code)).toContain(code)
  })
})

describe('MealItemInputSchema', () => {
  it('trims the description', () => {
    expect(MealItemInputSchema.parse({ ...item, description: '  Rice ' }).description).toBe('Rice')
  })

  it.each([
    ['the smallest quantity', { quantity: 0.001 }],
    ['the largest quantity', { quantity: 1_000_000 }],
    ['the largest energy', { energyKcal: 1_000_000 }],
    ['the largest grams', { proteinG: 100_000, carbohydrateG: 100_000, fatG: 100_000 }],
    [
      'all four nutrients unknown',
      { energyKcal: null, proteinG: null, carbohydrateG: null, fatG: null },
    ],
    ['all four nutrients 0', { energyKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 }],
  ])('accepts %s', (_case, patch) => {
    const input = { ...item, ...patch }

    expect(MealItemInputSchema.parse(input)).toEqual(input)
  })

  it.each([
    ['an empty description', { description: '' }],
    ['a blank description', { description: '   ' }],
    ['a 201-character description', { description: 'a'.repeat(201) }],
    ['a description containing NUL', { description: 'Ri\u0000ce' }],
    ['an empty unit', { unit: '' }],
    ['a 33-character unit', { unit: 'a'.repeat(33) }],
    ['quantity 0', { quantity: 0 }],
    ['quantity 0.0009', { quantity: 0.0009 }],
    ['quantity -1', { quantity: -1 }],
    ['quantity 1000001', { quantity: 1_000_001 }],
    ['quantity NaN', { quantity: Number.NaN }],
    ['quantity Infinity', { quantity: Number.POSITIVE_INFINITY }],
    ["quantity '12'", { quantity: '12' }],
    ['a nutrient of -0.1', { proteinG: -0.1 }],
    ['energy 1000001', { energyKcal: 1_000_001 }],
    ['grams 100001', { fatG: 100_001 }],
  ])('rejects %s', (_case, patch) => {
    expect(MealItemInputSchema.safeParse({ ...item, ...patch }).success).toBe(false)
  })

  it('rejects a nutrient key left out: null is required, because a missing value is not unknown', () => {
    const { fatG: _fatG, ...withoutFat } = item

    expect(MealItemInputSchema.safeParse(withoutFat).success).toBe(false)
  })
})

describe('MealInputSchema', () => {
  it.each([1, 30])('accepts an item count of %i', (count) => {
    const input = { ...meal, items: Array.from({ length: count }, () => item) }

    expect(MealInputSchema.parse(input)).toEqual(input)
  })

  it.each([
    ['0 items', { items: [] }],
    ['31 items', { items: Array.from({ length: 31 }, () => item) }],
    ['mealType brunch', { mealType: 'brunch' }],
  ])('rejects %s', (_case, patch) => {
    expect(MealInputSchema.safeParse({ ...meal, ...patch }).success).toBe(false)
  })

  it('rejects a missing timezone', () => {
    const { timezone: _timezone, ...withoutTimezone } = meal

    expect(MealInputSchema.safeParse(withoutTimezone).success).toBe(false)
  })
})

describe('MealReplaceSchema', () => {
  it('accepts a valid input plus the version it was edited from', () => {
    const replace = { ...meal, version: '2026-12-05T10:15:30.123456Z' }

    expect(MealReplaceSchema.parse(replace)).toEqual(replace)
  })

  it('rejects a replace without a version', () => {
    expect(MealReplaceSchema.safeParse(meal).success).toBe(false)
  })

  it.each(['', 'a b', 'a\u0000b', 'a'.repeat(65)])('rejects version %j', (version) => {
    expect(MealReplaceSchema.safeParse({ ...meal, version }).success).toBe(false)
  })
})

describe('MealSchema', () => {
  it('accepts a stored meal with unknown nutrients', () => {
    const stored = {
      id: '0f8fad5b-d9cb-469f-a165-70867728950e',
      mealType: 'lunch',
      // 12:30 in Berlin, which is UTC+1 in December.
      eatenAt: new Date(Date.UTC(2026, 11, 5, 11, 30)).toISOString(),
      timezone: 'Europe/Berlin',
      localDate: '2026-12-05',
      localTime: '12:30',
      version: '2026-12-05T11:30:00.123456Z',
      items: [
        {
          id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
          description: 'Rice',
          quantity: 150,
          unit: 'g',
          energyKcal: null,
          proteinG: null,
          carbohydrateG: null,
          fatG: null,
          nutritionSource: 'user_entered',
        },
      ],
    }

    expect(MealSchema.parse(stored)).toEqual(stored)
  })
})

describe('NutrientTotalSchema', () => {
  it('accepts an empty total', () => {
    const total = { sum: 0, unknownItems: 0 }

    expect(NutrientTotalSchema.parse(total)).toEqual(total)
  })

  it.each([-1, 1.5])('rejects unknownItems %s', (unknownItems) => {
    expect(NutrientTotalSchema.safeParse({ sum: 0, unknownItems }).success).toBe(false)
  })
})
