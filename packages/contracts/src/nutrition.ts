import { z } from 'zod'

/** Where a food record's nutrition data comes from. External records are identified by source + external ID. */
export const FoodSourceSchema = z.enum(['usda', 'open_food_facts', 'custom'])
export type FoodSource = z.infer<typeof FoodSourceSchema>

/**
 * A food's broad group, mapped from the provider's own grouping. The web picks a food's placeholder
 * icon from it, so it is coarse on purpose; it is never a nutrition claim.
 */
export const FoodCategorySchema = z.enum([
  'fruit',
  'vegetable',
  'grain',
  'baked',
  'dairy',
  'egg',
  'meat',
  'poultry',
  'seafood',
  'legume_nut',
  'fat',
  'sweet',
  'snack',
  'beverage',
  'mixed_dish',
  'herb_spice',
  'baby_food',
])
export type FoodCategory = z.infer<typeof FoodCategorySchema>

/**
 * The amount that stored nutrient values refer to: per 100 g when a mass conversion is known,
 * per 100 ml for volume-only data, or per 1 serving when the serving has no known gram weight.
 */
export const NutrientBasisUnitSchema = z.enum(['g', 'ml', 'serving'])
export type NutrientBasisUnit = z.infer<typeof NutrientBasisUnitSchema>

export const MealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack'])
export type MealType = z.infer<typeof MealTypeSchema>

/**
 * Provenance of a logged meal item's nutrition snapshot: what the API can vouch for.
 * - `catalog`: the API resolved the values from a food record (app.foods). Nothing writes it yet.
 * - `user_entered`: the client sent the values, typed or filled from a food search, and the user
 *   confirmed them. The API did not check them against a record.
 * - `estimated`: not resolved from a food record (for example an AI estimate awaiting review), so
 *   never presented as sourced data.
 */
export const NutritionSourceSchema = z.enum(['catalog', 'user_entered', 'estimated'])
export type NutritionSource = z.infer<typeof NutritionSourceSchema>
