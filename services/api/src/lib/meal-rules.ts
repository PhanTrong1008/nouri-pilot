import type { MealItem, NutrientTotal, NutritionTotals } from '@nouri-pilot/contracts'

type NutrientValues = Pick<MealItem, 'energyKcal' | 'proteinG' | 'carbohydrateG' | 'fatG'>

/**
 * Nutrition totals over the given items, per nutrient: the sum of the known values and the number of
 * items whose value is unknown. Unknown (null) is never added as 0, so while unknownItems is above 0
 * the sum is a lower bound.
 */
export function totalNutrition(items: readonly NutrientValues[]): NutritionTotals {
  return {
    energyKcal: total(
      items.map((item) => item.energyKcal),
      100,
    ), // numeric(9,2)
    proteinG: total(
      items.map((item) => item.proteinG),
      1000,
    ), // numeric(9,3)
    carbohydrateG: total(
      items.map((item) => item.carbohydrateG),
      1000,
    ),
    fatG: total(
      items.map((item) => item.fatG),
      1000,
    ),
  }
}

/**
 * Sums at the column's scale as integers, then divides once: stored values have exactly that many
 * decimals, so the sum is exact (0.1 + 0.2 is 0.3, not 0.30000000000000004).
 */
function total(values: readonly (number | null)[], scale: number): NutrientTotal {
  let scaledSum = 0
  let unknownItems = 0
  for (const value of values) {
    if (value === null) unknownItems += 1
    else scaledSum += Math.round(value * scale)
  }
  return { sum: scaledSum / scale, unknownItems }
}
