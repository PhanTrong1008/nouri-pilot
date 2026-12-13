import type { FoodCategory, FoodSource } from '@nouri-pilot/contracts'
import type { NutritionFacts } from './normalize'

/** Serving information as the provider describes it (e.g. "1 cup, chopped" weighing 91 g). */
export interface ServingInfo {
  amount: number
  /** Provider unit text such as "cup", "slice" or "g"; kept verbatim. */
  unit: string
  /** Grams in this serving when the provider states it; null when unknown. */
  gramWeight: number | null
  label: string | null
}

/**
 * A food record from any provider, normalized to explicit units. Maps onto `app.foods`, all but
 * `category` and `imageUrl`, which search maps per request and nothing stores yet.
 */
export interface NormalizedFood extends NutritionFacts {
  source: FoodSource
  /** Provider record ID (USDA FDC ID, Open Food Facts barcode); null for custom foods. */
  externalId: string | null
  name: string
  /** The provider's food group, mapped; null when the provider gives none this app maps. */
  category: FoodCategory | null
  brand: string | null
  /** The product's front photo on the provider's image host (https); null without one. */
  imageUrl: string | null
  /** Preparation state such as "raw", "boiled" or "fried"; null when the source does not say. */
  preparation: string | null
  serving: ServingInfo | null
}
