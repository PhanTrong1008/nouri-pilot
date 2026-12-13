import { z } from 'zod'
import { MEAL_LIMITS } from './meals'
import { FoodCategorySchema, FoodSourceSchema, NutrientBasisUnitSchema } from './nutrition'

/** Food search limits. The query schema and the web's Food field both read them. */
export const FOOD_SEARCH_LIMITS = {
  /** Shorter text matches too much, and every search spends the server's shared provider quotas. */
  minQueryLength: 2,
  /** The Food field's own limit: its text is the query. */
  maxQueryLength: MEAL_LIMITS.descriptionLength,
  /** Foods per provider per answer (each provider's page size). */
  results: 10,
} as const

// Query schemas carry no id: OpenAPI renders them as parameters, not components.
/** GET /api/v1/foods/search?query=: trimmed, from 2 to 200 characters. */
export const FoodSearchQuerySchema = z.object({
  query: z
    .string()
    .trim()
    .min(FOOD_SEARCH_LIMITS.minQueryLength)
    .max(FOOD_SEARCH_LIMITS.maxQueryLength),
})

// Loose like the meal responses: tightening an input rule must never make an answer fail in the web.
export const FoodSearchResultSchema = z
  .object({
    source: FoodSourceSchema,
    /**
     * The provider's record id: the FDC id for usda, the barcode for open_food_facts. Not an
     * app.foods id.
     */
    externalId: z.string().nullable(),
    /** As the provider writes it, such as "Apple, raw". Plain text, never HTML. */
    name: z.string(),
    /** The provider's food group, mapped; null when the provider gives none this app maps. */
    category: FoodCategorySchema.nullable(),
    /** A packaged product's brand, such as "Chobani"; null for generic foods. Plain text. */
    brand: z.string().nullable(),
    /**
     * A packaged product's front photo on the provider's image host; null without one. The API
     * sends only https URLs it checked. Open Food Facts photos are CC BY-SA: wherever one shows, so
     * does the credit.
     */
    imageUrl: z.url({ protocol: /^https$/ }).nullable(),
    /** What `nutrients` refer to: 100 g for USDA foods, 100 g or 100 ml for Open Food Facts. */
    basis: z.object({ amount: z.number(), unit: NutrientBasisUnitSchema }),
    /** Per basis amount, never per amount eaten. null is unknown, never 0. */
    nutrients: z.object({
      energyKcal: z.number().nullable(),
      proteinG: z.number().nullable(),
      carbohydrateG: z.number().nullable(),
      fatG: z.number().nullable(),
    }),
  })
  .meta({
    id: 'FoodSearchResult',
    description:
      'One food from a provider, with nutrients per basis amount. Unknown values are null, never 0.',
  })

export const FoodSearchResponseSchema = z
  .object({
    /** False when this server has no food provider set up: foods is empty and nothing was called. */
    configured: z.boolean(),
    /** USDA's foods, then Open Food Facts' products, each provider's best match first. */
    foods: z.array(FoodSearchResultSchema),
  })
  .meta({ id: 'FoodSearchResponse' })

export type FoodSearchResult = z.infer<typeof FoodSearchResultSchema>
export type FoodSearchResponse = z.infer<typeof FoodSearchResponseSchema>
