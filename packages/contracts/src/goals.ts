import { z } from 'zod'
import { BODY_LIMITS } from './body'

/**
 * Limits for daily nutrition goals. Goals are the user's own targets, never advice, so these are
 * typo guards. Nutrition goals are whole numbers (integer columns); the weight goal follows
 * BODY_LIMITS, like the weights it is compared with.
 */
export const GOAL_LIMITS = {
  minDaily: 1,
  maxEnergyKcal: 20_000,
  maxGrams: 2_000,
} as const

/** Required and nullable: null means no goal for that nutrient, never a goal of 0. */
const dailyGoal = (max: number) => z.int().min(GOAL_LIMITS.minDaily).max(max).nullable()

/** Body of PUT /api/v1/goals: every goal, each null when it is not set. */
export const GoalsInputSchema = z
  .object({
    /** Daily energy, kcal. */
    energyKcal: dailyGoal(GOAL_LIMITS.maxEnergyKcal),
    /** Daily protein, carbohydrate and fat, g. */
    proteinG: dailyGoal(GOAL_LIMITS.maxGrams),
    carbohydrateG: dailyGoal(GOAL_LIMITS.maxGrams),
    fatG: dailyGoal(GOAL_LIMITS.maxGrams),
    /** A target body weight, kg. */
    weightKg: z.number().min(BODY_LIMITS.minValue).max(BODY_LIMITS.maxWeightKg).nullable(),
  })
  .meta({
    id: 'GoalsInput',
    description:
      "The user's goals, replacing the saved ones: daily energy in kcal, daily protein, carbohydrate and fat in whole grams, and a target body weight in kg. null means no goal.",
  })

// Loose, like every response schema: tightening an input rule must never break stored rows.
export const GoalsSchema = z
  .object({
    energyKcal: z.number().nullable(),
    proteinG: z.number().nullable(),
    carbohydrateG: z.number().nullable(),
    fatG: z.number().nullable(),
    weightKg: z.number().nullable(),
  })
  .meta({
    id: 'Goals',
    description:
      'The same goals apply to every day, past ones included. Each is null when it is not set.',
  })

export type GoalsInput = z.infer<typeof GoalsInputSchema>
export type Goals = z.infer<typeof GoalsSchema>
