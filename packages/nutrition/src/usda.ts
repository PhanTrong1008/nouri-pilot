import { type FoodCategory, FoodCategorySchema } from '@nouri-pilot/contracts'
import type { NormalizedFood } from './food'
import { type EnergyUnit, type Measurement, normalizeNutrition } from './normalize'

/** The fields of a FoodData Central search hit (POST /v1/foods/search, `foods[]`) that the mapping reads. */
export interface UsdaSearchHit {
  fdcId: number
  description: string
  dataType: string
  /**
   * Foundation and SR Legacy: the food group's name, such as "Poultry Products". Survey (FNDDS): the
   * WWEIA category, such as "Apples".
   */
  foodCategory?: string | undefined
  /** Survey (FNDDS): the 8-digit food code, whose first two digits name the food's group. */
  foodCode?: number | undefined
  foodNutrients: readonly {
    nutrientId: number
    unitName?: string | undefined
    value?: number | null | undefined
  }[]
}

/** Data types whose `foodNutrients` are per 100 g. Branded is left out: its values can be per 100 ml. */
export const USDA_PER_100_G_DATA_TYPES = ['Foundation', 'SR Legacy', 'Survey (FNDDS)'] as const

/**
 * Energy entries, best first: 1008 "Energy" in kcal; 2048 and 2047, the Atwater specific and general
 * factors, which newer Foundation records carry instead of 1008; then 1062 in kJ, converted.
 */
const ENERGY = [
  [1008, 'kcal'],
  [2048, 'kcal'],
  [2047, 'kcal'],
  [1062, 'kJ'],
] as const satisfies readonly (readonly [number, EnergyUnit])[]
const PROTEIN = 1003
/** Carbohydrate, by difference. */
const CARBOHYDRATE = 1005
const FAT = 1004

/**
 * Foundation and SR Legacy food groups (FDC's food_category table), by name. American Indian/Alaska
 * Native Foods mixes every group, so it stays unmapped, as do the Branded and quality-control groups,
 * which these data types never use.
 */
const FOOD_GROUPS = new Map<string, FoodCategory>([
  ['Dairy and Egg Products', 'dairy'],
  ['Spices and Herbs', 'herb_spice'],
  ['Baby Foods', 'baby_food'],
  ['Fats and Oils', 'fat'],
  ['Poultry Products', 'poultry'],
  ['Soups, Sauces, and Gravies', 'mixed_dish'],
  ['Sausages and Luncheon Meats', 'meat'],
  ['Breakfast Cereals', 'grain'],
  ['Fruits and Fruit Juices', 'fruit'],
  ['Pork Products', 'meat'],
  ['Vegetables and Vegetable Products', 'vegetable'],
  ['Nut and Seed Products', 'legume_nut'],
  ['Beef Products', 'meat'],
  ['Beverages', 'beverage'],
  ['Finfish and Shellfish Products', 'seafood'],
  ['Legumes and Legume Products', 'legume_nut'],
  ['Lamb, Veal, and Game Products', 'meat'],
  ['Baked Products', 'baked'],
  ['Sweets', 'sweet'],
  ['Cereal Grains and Pasta', 'grain'],
  ['Fast Foods', 'mixed_dish'],
  ['Meals, Entrees, and Side Dishes', 'mixed_dish'],
  ['Snacks', 'snack'],
  ['Restaurant Foods', 'mixed_dish'],
  ['Alcoholic Beverages', 'beverage'],
])

/**
 * Survey (FNDDS) food code prefixes (the code's first two digits) by group. FNDDS has kept this
 * coding scheme across releases, unlike the WWEIA category names search also sends (about 170, some
 * renamed per release). 59, 89 and 99 (meat substitutes, foods coded "for use with" others, recipe
 * ingredients) stay unmapped.
 */
const FNDDS_PREFIXES: Readonly<Record<FoodCategory, readonly number[]>> = {
  fruit: [61, 62, 63],
  vegetable: [71, 72, 73, 74, 75],
  grain: [50, 56, 57],
  baked: [51, 52, 55],
  dairy: [11, 12, 14],
  egg: [31, 32, 33],
  meat: [20, 21, 22, 23, 25],
  poultry: [24],
  seafood: [26],
  legume_nut: [41, 42, 43],
  fat: [81, 82, 83],
  sweet: [13, 53, 91],
  snack: [54],
  beverage: [64, 78, 92, 93, 94, 95],
  mixed_dish: [27, 28, 34, 58, 77],
  herb_spice: [],
  baby_food: [67, 76],
}
const FNDDS_GROUPS = new Map(
  FoodCategorySchema.options.flatMap((category) =>
    FNDDS_PREFIXES[category].map((prefix) => [prefix, category] as const),
  ),
)

/**
 * The hit's group: a Survey hit by its food code, the others by their food group's name. FNDDS codes
 * baby foods and formulas under their food type (formula under milk, toddler cereal under grains),
 * but their WWEIA categories ("Baby food: cereals", "Formula, ready-to-feed") keep them apart, as SR
 * Legacy's "Baby Foods" group does. SR Legacy and Foundation file eggs under "Dairy and Egg
 * Products"; their names start with the word Egg or Eggs, which Eggnog does not.
 */
function categoryOf(hit: UsdaSearchHit, name: string): FoodCategory | null {
  if (hit.dataType === 'Survey (FNDDS)') {
    if (/^(Baby |Formula\b)/.test(hit.foodCategory ?? '')) return 'baby_food'
    const prefix = hit.foodCode === undefined ? undefined : Math.floor(hit.foodCode / 1_000_000)
    return prefix === undefined ? null : (FNDDS_GROUPS.get(prefix) ?? null)
  }
  const group = hit.foodCategory === undefined ? null : (FOOD_GROUPS.get(hit.foodCategory) ?? null)
  return group === 'dairy' && /^eggs?\b/i.test(name) ? 'egg' : group
}

/**
 * One search hit as a NormalizedFood per 100 g, or null when this app cannot use it: a data type
 * that is not per 100 g, or a blank description. Entries are matched by nutrientId and unit, case
 * ignored (search writes KCAL and G), never by name (1008 and 1062 are both "Energy") or position.
 */
export function fromUsdaSearchHit(hit: UsdaSearchHit): NormalizedFood | null {
  const name = hit.description.trim()
  const per100g: readonly string[] = USDA_PER_100_G_DATA_TYPES
  if (name === '' || !per100g.includes(hit.dataType)) return null

  /** The value reported in `unit`, or null when the entry is missing, has no value or is below 0. */
  function reported(nutrientId: number, unit: string): number | null {
    const entry = hit.foodNutrients.find(
      (candidate) =>
        candidate.nutrientId === nutrientId &&
        candidate.unitName?.toLowerCase() === unit.toLowerCase(),
    )
    const value = entry?.value ?? null
    // Below 0 happens to carbohydrate by difference (100 g minus the rest; 2727569 reports
    // -0.428 g). The true value is near 0 but unknown, so it is unknown here, never an invented 0.
    return value !== null && value >= 0 ? value : null
  }
  function grams(nutrientId: number): Measurement<'g'> | null {
    const value = reported(nutrientId, 'g')
    return value === null ? null : { value, unit: 'g' }
  }
  const energy = ENERGY.map(([id, unit]) => ({ value: reported(id, unit), unit })).find(
    (candidate): candidate is Measurement<EnergyUnit> => candidate.value !== null,
  )

  return {
    source: 'usda',
    externalId: String(hit.fdcId),
    name,
    category: categoryOf(hit, name),
    // Branded foods are not searched, and parsing a brand out of a description would be a guess.
    brand: null,
    // FoodData Central has no food photos.
    imageUrl: null,
    // No FDC data type has a structured preparation field.
    preparation: null,
    // shortcut: portions are not mapped (only Survey hits carry them in search, as foodMeasures);
    // map them when household measures are added.
    serving: null,
    ...normalizeNutrition({
      reference: { amount: 100, unit: 'g' },
      energy: energy ?? null,
      protein: grams(PROTEIN),
      carbohydrate: grams(CARBOHYDRATE),
      fat: grams(FAT),
    }),
  }
}
