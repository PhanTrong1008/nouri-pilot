/**
 * Open Food Facts search: the `search` half of FoodProvider, through search-a-licious
 * (search.openfoodfacts.org), Open Food Facts' full-text search. Its product API host
 * (OPEN_FOOD_FACTS_BASE_URL) has no full-text search fit for typing.
 * - One POST per search, so the user's text is never in Open Food Facts' URL.
 * - The User-Agent names the app and OPEN_FOOD_FACTS_CONTACT, as Open Food Facts asks every app to.
 * - Each hit is validated and mapped on its own (fromOpenFoodFactsSearchHit). A hit without a
 *   barcode cannot be read; a product without a name or energy is left out. Neither is logged.
 * - Failures follow lib/food-provider.ts: every one is food_provider_unavailable (503), and its
 *   cause never holds the search text or an upstream body.
 */
import {
  type FoodProvider,
  fromOpenFoodFactsSearchHit,
  OPEN_FOOD_FACTS_SEARCH_FIELDS,
  type OpenFoodFactsSearchHit,
} from '@nouri-pilot/nutrition'
import { z } from 'zod'
import {
  fetchProviderJson,
  PROVIDER_TIMEOUT_MS,
  providerUnavailable,
  searchText,
} from '../../lib/food-provider'

export interface OpenFoodFactsSearchOptions {
  /** Where Open Food Facts can reach whoever runs this server: an email address or a URL. */
  contact: string
  /** Defaults to the global fetch, looked up per call. Tests inject a fake. */
  fetch?: (request: Request) => Promise<Response>
  /** Covers the call and reading the body. */
  timeoutMs?: number
}

const SEARCH_URL = 'https://search.openfoodfacts.org/search'

const SearchResponseSchema = z.object({ hits: z.array(z.unknown()) })
// Read only for the name, the brand, the unit or the photo, so an unexpected shape drops that
// field, never the product.
const optionalText = z.string().optional().catch(undefined)
const optionalNumber = z.number().optional().catch(undefined)
const HitSchema = z.object({
  // Digits only: it is also the product's address on openfoodfacts.org.
  code: z.string().regex(/^\d+$/),
  product_name: optionalText,
  product_name_en: optionalText,
  generic_name: optionalText,
  generic_name_en: optionalText,
  brands: z.array(z.string()).optional().catch(undefined),
  nutrition_data_per: optionalText,
  product_quantity_unit: optionalText,
  serving_quantity_unit: optionalText,
  nutriments: z
    .object({
      'energy-kcal_100g': optionalNumber,
      'energy-kj_100g': optionalNumber,
      proteins_100g: optionalNumber,
      carbohydrates_100g: optionalNumber,
      fat_100g: optionalNumber,
    })
    .optional()
    .catch(undefined),
  image_front_small_url: optionalText,
}) satisfies z.ZodType<OpenFoodFactsSearchHit>

// shortcut: no retries and no cache. Open Food Facts documents no limit for this search (10 a minute
// per IP for its older search API, and it bans IPs that keep going), and every user's search leaves
// from this server's IP. Add a server-side cache by normalized text, then a rate limiter, when 429
// causes show up in the logs.
export function createOpenFoodFactsSearch({
  contact,
  fetch: send = (request) => fetch(request),
  timeoutMs = PROVIDER_TIMEOUT_MS,
}: OpenFoodFactsSearchOptions): FoodProvider['search'] {
  return async ({ text, limit }, { signal }) => {
    const query = searchText(text)
    if (query === '') return []

    const parsed = await fetchProviderJson(
      (combined) =>
        new Request(SEARCH_URL, {
          method: 'POST',
          headers: {
            'User-Agent': `NouriPilot/0.1 (${contact})`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          // langs picks the name fields searched: English, the app's language.
          body: JSON.stringify({
            q: query,
            langs: ['en'],
            page_size: limit,
            fields: OPEN_FOOD_FACTS_SEARCH_FIELDS,
          }),
          signal: combined,
        }),
      { provider: 'Open Food Facts', send, timeoutMs, signal, statusCause },
    )

    const body = SearchResponseSchema.safeParse(parsed)
    if (!body.success) throw providerUnavailable('Open Food Facts search response was not readable')
    const hits = body.data.hits.map((hit) => HitSchema.safeParse(hit))
    if (hits.length > 0 && !hits.some((hit) => hit.success)) {
      // The format changed: never a quiet "No matching foods".
      throw providerUnavailable(`none of ${hits.length} Open Food Facts hits could be read`)
    }
    // Search's order: best match first.
    return hits.flatMap((hit) => {
      const food = hit.success ? fromOpenFoodFactsSearchHit(hit.data) : null
      return food ? [food] : []
    })
  }
}

function statusCause(status: number): string {
  if (status === 429) return 'Open Food Facts rate limit reached (HTTP 429)'
  return `Open Food Facts responded with HTTP ${status}`
}
