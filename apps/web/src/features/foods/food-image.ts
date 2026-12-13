import type { FoodCategory, FoodSearchResult } from '@nouri-pilot/contracts'
import appleRed from './images/apple-red.webp'
import banana from './images/banana.webp'
import broccoliRaw from './images/broccoli-raw.webp'
import chickenBreastGrilled from './images/chicken-breast-grilled.webp'
import chickenBreastRaw from './images/chicken-breast-raw.webp'
import eggBoiled from './images/egg-boiled.webp'
import eggFried from './images/egg-fried.webp'
import oatmeal from './images/oatmeal.webp'
import riceWhiteCooked from './images/rice-white-cooked.webp'
import riceWhiteDry from './images/rice-white-dry.webp'

/**
 * What a food's thumbnail shows, resolved from the food in one place, so components never read
 * provider fields. A picture's provenance is its own: the food's `source` is where the nutrients
 * come from.
 * - product: a packaged food's own front photo, drawn whole, from the provider's image host (Open
 *   Food Facts). Its licence (CC BY-SA) asks for a credit wherever it shows, which the list gives.
 * - illustration: a curated public-domain photo of a generic food (images/README.md). It shows what
 *   the food looks like, never the user's portion or preparation, and the list says so.
 * - placeholder: the category's icon, or a general food icon when the category is unknown.
 */
export type FoodImage =
  | { kind: 'product' | 'illustration'; url: string; category: FoodCategory | null }
  | { kind: 'placeholder'; category: FoodCategory | null }

/**
 * Curated photos, each with the FoodData Central records it fairly shows, by FDC id: an id names one
 * record, so a photo never spreads to look-alike names (rice flour, fried rice). Records whose look
 * the photo would misstate (another color, preparation or cut) keep their category icon; the
 * comments name the ones left out on purpose.
 * shortcut: FDC ids are not permanent. USDA gives a revised record a new id, and every Survey
 * (FNDDS) food a new one with each release, so these photos quietly fall back to icons. Re-check the
 * ids at each FoodData Central release, or key Survey photos by FNDDS food code, which lasts across
 * releases but would need a new field in FoodSearchResult.
 */
export const CURATED_PHOTOS: readonly { url: string; fdcIds: readonly number[] }[] = [
  // Raw ripe bananas. Not "Bananas, overripe, raw" (1105073): its peel is brown.
  { url: banana, fdcIds: [2709224, 173944, 1105314] },
  // Raw red apples with skin: unnamed, fuji, gala, honeycrisp and red delicious. Not granny smith
  // (green), golden delicious (yellow), peeled or cooked.
  {
    url: appleRed,
    fdcIds: [2709215, 171688, 167793, 168201, 168204, 1750339, 1750340, 1750341, 1750343],
  },
  // Plain cooked white rice: long, medium or short grain, parboiled or instant, with or without
  // salt or fat, and as a recipe ingredient. Not glutinous, white and wild, Puerto Rican style, or
  // rice cooked with vegetables or a sauce (each its own record).
  {
    url: riceWhiteCooked,
    fdcIds: [
      2708408, 2708403, 2708404, 2708405, 2708406, 2708407, 2710788, 168878, 168880, 168882, 168930,
      168932, 168935, 169708, 169710, 169712, 169753, 169757, 169759,
    ],
  },
  // Dry white rice: long, medium or short grain. Not parboiled (golden grains), instant or
  // glutinous.
  { url: riceWhiteDry, fdcIds: [168877, 168879, 168881, 168931, 169756, 169760, 2512381] },
  // Hard-boiled eggs. Not "Egg, whole, boiled or poached" (2707154): no one photo shows both.
  { url: eggBoiled, fdcIds: [173424] },
  // Fried eggs, whatever the fat.
  {
    url: eggFried,
    fdcIds: [
      173423, 2707155, 2707156, 2707157, 2707158, 2707159, 2707160, 2707161, 2707162, 2707163,
    ],
  },
  // Raw boneless, skinless chicken breast. Not with skin (171474, 2727569).
  { url: chickenBreastRaw, fdcIds: [2646170, 171077, 171509] },
  // Grilled skinless chicken breast without sauce. Not with skin or sauce (2705967, 2705969,
  // 2705970).
  { url: chickenBreastGrilled, fdcIds: [2705968, 171534, 171536] },
  // Plain cooked oatmeal made with milk or non-dairy milk, regular, quick or instant, or unspecified
  // (NFS, fast food). Not made with water (2708381, 173905 and others): the photo shows milk. Not
  // flavored, multigrain or reduced sugar, and not dry oats.
  {
    url: oatmeal,
    fdcIds: [
      2708380, 2708378, 2708383, 2708384, 2708385, 2708386, 2708389, 2708390, 2708391, 2708392,
    ],
  },
  // Raw broccoli. Not cooked.
  { url: broccoliRaw, fdcIds: [2709643, 170379, 747447] },
]

const CURATED_BY_FDC_ID = new Map(
  CURATED_PHOTOS.flatMap(({ url, fdcIds }) => fdcIds.map((id) => [String(id), url] as const)),
)

/**
 * A food's thumbnail: its own product photo, else its curated photo when one fairly shows it, else
 * its category's icon.
 */
export function foodImage({ source, externalId, category, imageUrl }: FoodSearchResult): FoodImage {
  if (imageUrl !== null) return { kind: 'product', url: imageUrl, category }
  const url =
    source === 'usda' && externalId !== null ? CURATED_BY_FDC_ID.get(externalId) : undefined
  return url ? { kind: 'illustration', url, category } : { kind: 'placeholder', category }
}
