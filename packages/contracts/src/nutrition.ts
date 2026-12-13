import { z } from 'zod'

/** Where a food record's nutrition data comes from. External records are identified by source + external ID. */
export const FoodSourceSchema = z.enum(['usda', 'open_food_facts', 'custom'])
export type FoodSource = z.infer<typeof FoodSourceSchema>

/**
 * The amount that stored nutrient values refer to: per 100 g when a mass conversion is known,
 * per 100 ml for volume-only data, or per 1 serving when the serving has no known gram weight.
 */
export const NutrientBasisUnitSchema = z.enum(['g', 'ml', 'serving'])
export type NutrientBasisUnit = z.infer<typeof NutrientBasisUnitSchema>

export const MealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack'])
export type MealType = z.infer<typeof MealTypeSchema>

/**
 * Provenance of a logged meal item's nutrition snapshot. `estimated` marks values that were not
 * resolved from a food record (for example an AI estimate awaiting review), so they are never
 * presented as sourced data.
 */
export const NutritionSourceSchema = z.enum(['catalog', 'user_entered', 'estimated'])
export type NutritionSource = z.infer<typeof NutritionSourceSchema>
