import type { NormalizedFood } from './food'
import { type EnergyUnit, type Measurement, normalizeNutrition } from './normalize'

/**
 * The fields of an Open Food Facts search hit (search-a-licious POST /search, `hits[]`) that the
 * mapping reads. Search leaves a field out when the product has none.
 */
export interface OpenFoodFactsSearchHit {
  /** The barcode. A string: leading zeros count. */
  code: string
  product_name?: string | undefined
  product_name_en?: string | undefined
  generic_name?: string | undefined
  generic_name_en?: string | undefined
  /** Brand tags such as "xx:Chobani" ("xx" is no particular language), main brand first. */
  brands?: readonly string[] | undefined
  /** What the label's values were entered per: "100g", "100ml" or "serving". */
  nutrition_data_per?: string | undefined
  /** The unit of the package's quantity, usually "g" or "ml". */
  product_quantity_unit?: string | undefined
  /** The unit of one serving, usually "g" or "ml". */
  serving_quantity_unit?: string | undefined
  /** Per 100 g, or per 100 ml for a liquid: Open Food Facts uses these keys for both. */
  nutriments?:
    | {
        'energy-kcal_100g'?: number | undefined
        'energy-kj_100g'?: number | undefined
        proteins_100g?: number | undefined
        carbohydrates_100g?: number | undefined
        fat_100g?: number | undefined
      }
    | undefined
  /** The front photo in the product's main language, 200 px on its longer side. */
  image_front_small_url?: string | undefined
}

/** The fields to ask search for: those the mapping reads, nothing more. */
export const OPEN_FOOD_FACTS_SEARCH_FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'generic_name',
  'generic_name_en',
  'brands',
  'nutrition_data_per',
  'product_quantity_unit',
  'serving_quantity_unit',
  'nutriments',
  'image_front_small_url',
] as const satisfies readonly (keyof OpenFoodFactsSearchHit)[]

const IMAGE_HOST = 'https://images.openfoodfacts.org/images/products/'
/** A front photo at the 200 px size, by barcode folder and file name. */
const FRONT_IMAGE =
  /^https:\/\/images\.openfoodfacts\.org\/images\/products\/([\d/]+)\/(front_[a-z]{2,3}\.\d+\.200\.jpg)$/

/**
 * One search hit as a NormalizedFood per 100 g or 100 ml, or null when this app cannot use it: no
 * name in any field, or no energy. A product without energy cannot fill a meal row's main value,
 * and it is usually an unfinished record. Values below 0 are unknown, never an invented 0.
 */
export function fromOpenFoodFactsSearchHit(hit: OpenFoodFactsSearchHit): NormalizedFood | null {
  // English first: the app is in English, and many products are named only in their own language.
  const name = [hit.product_name_en, hit.product_name, hit.generic_name_en, hit.generic_name]
    .map(clean)
    .find((text) => text !== '')
  const values = hit.nutriments
  const energy =
    measured(values?.['energy-kcal_100g'], 'kcal') ?? measured(values?.['energy-kj_100g'], 'kJ')
  if (name === undefined || energy === null) return null

  return {
    source: 'open_food_facts',
    externalId: hit.code,
    name,
    // shortcut: categories are not mapped, so a product shows the general food icon until its
    // photo loads. Map categories_tags to FoodCategory when products without photos need icons.
    category: null,
    brand: clean(hit.brands?.[0]?.replace(/^[a-z]{2}:/, '')) || null,
    imageUrl: frontImageUrl(hit.image_front_small_url),
    // The values are as sold; values for the prepared product are not read.
    preparation: null,
    // shortcut: servings are not mapped, as for USDA; map them when household measures are added.
    serving: null,
    ...normalizeNutrition({
      reference: { amount: 100, unit: perMilliliter(hit) ? 'ml' : 'g' },
      energy,
      protein: measured(values?.proteins_100g, 'g'),
      carbohydrate: measured(values?.carbohydrates_100g, 'g'),
      fat: measured(values?.fat_100g, 'g'),
    }),
  }
}

/** Spaces collapsed and trimmed; '' when there is no text. */
function clean(text: string | undefined): string {
  return text?.replace(/\s+/g, ' ').trim() ?? ''
}

/** The value in `unit`, or null when it is missing, below 0 or not a finite number. */
function measured<Unit extends EnergyUnit | 'g'>(
  value: number | undefined,
  unit: Unit,
): Measurement<Unit> | null {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? { value, unit } : null
}

/**
 * Whether the values are per 100 ml. "100ml" says so, and "serving" means per 100 of the serving's
 * unit, as Open Food Facts derives them. "100g" is no proof: drinks are often entered that way
 * (Coca-Cola, 5449000054227), so a product sold or served by the ml counts as a liquid.
 * shortcut: a heuristic. It misreads a solid sold by volume (an ice cream tub in ml) and a drink
 * entered in grams throughout; the filled row shows the unit, and the user can change it.
 */
function perMilliliter(hit: OpenFoodFactsSearchHit): boolean {
  const per = hit.nutrition_data_per
  if (per === '100ml') return true
  if (per === 'serving') return hit.serving_quantity_unit === 'ml'
  return hit.product_quantity_unit === 'ml' || hit.serving_quantity_unit === 'ml'
}

/**
 * The photo's URL when it is a front photo on Open Food Facts' image host, else null: the browser
 * loads it, so nothing else may pass. Search writes the folder of a barcode of 8 digits or fewer
 * unsplit (00737573), which the image host serves only through a rewrite it calls temporary; the
 * lasting folder pads the barcode to 13 digits and splits it like the others (000/000/073/7573).
 */
function frontImageUrl(url: string | undefined): string | null {
  const match = url?.match(FRONT_IMAGE)
  if (!match) return null
  const [, folder = '', file = ''] = match
  const lasting = /^\d{1,8}$/.test(folder)
    ? folder.padStart(13, '0').replace(/^(\d{3})(\d{3})(\d{3})(\d{4})$/, '$1/$2/$3/$4')
    : folder
  return `${IMAGE_HOST}${lasting}/${file}`
}
