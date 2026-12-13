import { describe, expect, it } from 'vitest'
import { GoalsInputSchema, GoalsSchema } from './goals'

// Limits are written out instead of read from GOAL_LIMITS, so changing a public limit fails here.

const goals = {
  energyKcal: 2_200,
  proteinG: 120,
  carbohydrateG: 250,
  fatG: 70,
  weightKg: 72.5,
}

describe('GoalsInputSchema', () => {
  it.each([
    ['the smallest goals', { energyKcal: 1, proteinG: 1, carbohydrateG: 1, fatG: 1, weightKg: 1 }],
    [
      'the largest goals',
      { energyKcal: 20_000, proteinG: 2_000, carbohydrateG: 2_000, fatG: 2_000, weightKg: 500 },
    ],
    [
      'no goals at all',
      { energyKcal: null, proteinG: null, carbohydrateG: null, fatG: null, weightKg: null },
    ],
    ['a weight goal in hundredths', { weightKg: 72.35 }],
  ])('accepts %s', (_case, patch) => {
    const input = { ...goals, ...patch }

    expect(GoalsInputSchema.parse(input)).toEqual(input)
  })

  // Nutrition goals are whole numbers (integer columns); a goal of 0 is never "no goal", which is null.
  it.each([
    ['energy 0', { energyKcal: 0 }],
    ['energy 20001', { energyKcal: 20_001 }],
    ['energy 2000.5', { energyKcal: 2000.5 }],
    ['protein 0', { proteinG: 0 }],
    ['protein 2001', { proteinG: 2_001 }],
    ['protein 120.5', { proteinG: 120.5 }],
    ['carbohydrate 0', { carbohydrateG: 0 }],
    ['carbohydrate 2001', { carbohydrateG: 2_001 }],
    ['carbohydrate 250.5', { carbohydrateG: 250.5 }],
    ['fat 0', { fatG: 0 }],
    ['fat 2001', { fatG: 2_001 }],
    ['fat 70.5', { fatG: 70.5 }],
    ['weight 0.99', { weightKg: 0.99 }],
    ['weight 500.01', { weightKg: 500.01 }],
    ["energy '2200'", { energyKcal: '2200' }],
  ])('rejects %s', (_case, patch) => {
    expect(GoalsInputSchema.safeParse({ ...goals, ...patch }).success).toBe(false)
  })

  it.each(Object.keys(goals))(
    'rejects %s left out: a PUT replaces every goal, so an unset one is sent as null',
    (key) => {
      const input = Object.fromEntries(Object.entries(goals).filter(([name]) => name !== key))

      expect(GoalsInputSchema.safeParse(input).success).toBe(false)
    },
  )

  it('strips unknown keys, such as a user id', () => {
    const input = { ...goals, userId: '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21' }

    expect(GoalsInputSchema.parse(input)).toEqual(goals)
  })
})

describe('GoalsSchema', () => {
  it('accepts stored goals past the input limits, so tightening a limit never breaks a saved row', () => {
    const stored = {
      energyKcal: 30_000,
      proteinG: 3_000,
      carbohydrateG: null,
      fatG: null,
      weightKg: 999.99,
    }

    expect(GoalsSchema.parse(stored)).toEqual(stored)
  })
})
