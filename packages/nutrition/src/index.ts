export type { NormalizedFood, ServingInfo } from './food'
export {
  type EnergyUnit,
  type Macronutrients,
  type Measurement,
  type NutrientMassUnit,
  type NutritionFacts,
  NutritionNormalizationError,
  normalizeNutrition,
  type SourceNutrition,
} from './normalize'
export {
  fromOpenFoodFactsSearchHit,
  OPEN_FOOD_FACTS_SEARCH_FIELDS,
  type OpenFoodFactsSearchHit,
} from './open-food-facts'
export type { FoodProvider, FoodProviderContext, FoodSearchQuery } from './provider'
export {
  GRAMS_PER_MASS_UNIT,
  isMassUnit,
  isVolumeUnit,
  KILOJOULES_PER_KILOCALORIE,
  type MassUnit,
  MILLILITERS_PER_VOLUME_UNIT,
  type QuantityUnit,
  type VolumeUnit,
} from './units'
export { fromUsdaSearchHit, USDA_PER_100_G_DATA_TYPES, type UsdaSearchHit } from './usda'
