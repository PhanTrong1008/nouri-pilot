import { FoodSearchResponseSchema } from '@nouri-pilot/contracts'
import { apiGet } from '@/lib/api-client'

/**
 * Foods matching `query` from the API's food search (USDA FoodData Central and Open Food Facts).
 * The meal form reaches it through MealSource.foodSearch.
 */
export function searchFoods(query: string) {
  return apiGet(`/api/v1/foods/search?${new URLSearchParams({ query })}`, FoodSearchResponseSchema)
}
