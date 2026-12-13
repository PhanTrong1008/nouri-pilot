/**
 * USDA FoodData Central search: the `search` half of FoodProvider (getById waits for its first caller).
 * - One POST per search, with the key in the X-Api-Key header, so neither the key nor the user's
 *   text is ever in USDA's URL.
 * - Each hit is validated and mapped on its own (fromUsdaSearchHit). A hit that cannot be read is
 *   skipped.
 * - Failures follow lib/food-provider.ts: every one is food_provider_unavailable (503), and its
 *   cause never holds the key, the search text or an upstream body.
 */
import {
  type FoodProvider,
  fromUsdaSearchHit,
  USDA_PER_100_G_DATA_TYPES,
  type UsdaSearchHit,
} from '@nouri-pilot/nutrition'
import { z } from 'zod'
import {
  fetchProviderJson,
  PROVIDER_TIMEOUT_MS,
  providerUnavailable,
  searchText,
} from '../../lib/food-provider'

export interface UsdaSearchOptions {
  apiKey: string
  /** Defaults to the global fetch, looked up per call. Tests inject a fake. */
  fetch?: (request: Request) => Promise<Response>
  /** Covers the call and reading the body. */
  timeoutMs?: number
}

const SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search'

const SearchResponseSchema = z.object({ foods: z.array(z.unknown()) })
// Hand-written, not generated: FDC's published OpenAPI describes search nutrients as
// { number, name, amount }, but live hits carry { nutrientId, unitName, value }. Only the fields the
// mapping reads are checked.
const HitSchema = z.object({
  fdcId: z.int().positive(),
  description: z.string(),
  dataType: z.string(),
  // Read only for the food's group, so an unexpected shape drops the group, never the food.
  foodCategory: z.string().optional().catch(undefined),
  foodCode: z.int().optional().catch(undefined),
  foodNutrients: z.array(
    z.object({
      nutrientId: z.int(),
      unitName: z.string().optional(),
      value: z.number().nullable().optional(),
    }),
  ),
}) satisfies z.ZodType<UsdaSearchHit>

// shortcut: no retries and no cache. One key serves every user (1,000 requests an hour, then blocked
// for an hour), so a retry can turn a 429 into a longer outage. Add a server-side cache, then a rate
// limiter, when 429 causes show up in the logs or a second real user shares the key.
export function createUsdaSearch({
  apiKey,
  fetch: send = (request) => fetch(request),
  timeoutMs = PROVIDER_TIMEOUT_MS,
}: UsdaSearchOptions): FoodProvider['search'] {
  return async ({ text, limit }, { signal }) => {
    const query = searchText(text)
    if (query === '') return []

    const parsed = await fetchProviderJson(
      (combined) =>
        new Request(SEARCH_URL, {
          method: 'POST',
          headers: {
            'X-Api-Key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            query,
            dataType: USDA_PER_100_G_DATA_TYPES,
            pageSize: limit,
            requireAllWords: true,
          }),
          signal: combined,
        }),
      { provider: 'USDA', send, timeoutMs, signal, statusCause },
    )

    const body = SearchResponseSchema.safeParse(parsed)
    if (!body.success) throw providerUnavailable('USDA search response was not readable')
    // Skipped hits are not logged.
    const foods = body.data.foods.flatMap((hit) => {
      const read = HitSchema.safeParse(hit)
      const food = read.success ? fromUsdaSearchHit(read.data) : null
      return food ? [food] : []
    })
    if (body.data.foods.length > 0 && foods.length === 0) {
      // FDC changed its format: never a quiet "No matching foods".
      throw providerUnavailable(`none of ${body.data.foods.length} USDA hits could be read`)
    }
    // USDA's order: best match first.
    return foods
  }
}

function statusCause(status: number): string {
  if (status === 403) return 'USDA rejected the key (HTTP 403): check USDA_API_KEY'
  if (status === 429)
    return 'USDA rate limit reached (HTTP 429): the key is blocked for up to an hour'
  return `USDA responded with HTTP ${status}`
}
