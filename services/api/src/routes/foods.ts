import { createRoute, type OpenAPIHono } from '@hono/zod-openapi'
import {
  ApiErrorSchema,
  FOOD_SEARCH_LIMITS,
  FoodSearchQuerySchema,
  FoodSearchResponseSchema,
} from '@nouri-pilot/contracts'
import type { FoodProvider } from '@nouri-pilot/nutrition'
import type { MiddlewareHandler } from 'hono'
import type { AppEnv } from '../lib/app-env'
import type { Logger } from '../lib/logger'
import type { AuthEnv } from '../middleware/auth'

const errorContent = { 'application/json': { schema: ApiErrorSchema } }

export function registerFoodRoutes(
  app: OpenAPIHono<AppEnv>,
  {
    requireUser,
    foodSearches,
    logger,
  }: {
    requireUser: MiddlewareHandler<AuthEnv>
    /** One search per provider set up, in the order their foods are listed; empty when none is. */
    foodSearches: readonly FoodProvider['search'][]
    logger: Logger
  },
): void {
  // Declared here rather than at module level because the auth middleware is injected.
  const searchFoodsRoute = createRoute({
    method: 'get',
    path: '/api/v1/foods/search',
    operationId: 'searchFoods',
    tags: ['Foods'],
    summary: 'Search foods in USDA FoodData Central and Open Food Facts',
    description:
      "Up to 10 generic foods from USDA FoodData Central (Foundation, SR Legacy and Survey (FNDDS)), per 100 g, with a broad food group (`category`, mapped from USDA's own groups; null when unmapped). Then up to 10 packaged products from Open Food Facts, per 100 g or 100 ml, with a `brand` and a front photo (`imageUrl`) when they have one; their `category` is null. Each provider's best match comes first. Unknown values are null, never 0. Only the providers set up on the server are called: USDA with `USDA_API_KEY`, Open Food Facts with `OPEN_FOOD_FACTS_CONTACT`. With neither, `configured` is false and `foods` is empty. When one provider fails, the answer lists the other's foods. Open Food Facts data is ODbL and its photos CC BY-SA: show the credit with them.",
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    // shortcut: GET puts the search text (a would-be meal description) in our URL. Our access log
    // keeps only the route pattern, but a proxy or host that logs URLs would keep the text. Switch
    // to POST with a JSON body before deploying behind one.
    request: { query: FoodSearchQuerySchema },
    responses: {
      200: {
        description:
          "Matching foods: USDA's, then Open Food Facts', each provider's best match first",
        content: { 'application/json': { schema: FoodSearchResponseSchema } },
      },
      400: {
        description:
          'The query is missing, or shorter than 2 or longer than 200 characters after trimming (validation_failed)',
        content: errorContent,
      },
      401: { description: 'Missing, invalid or expired access token', content: errorContent },
      500: { description: 'Unexpected server error', content: errorContent },
      503: {
        description:
          "Every provider set up failed, timed out, refused the server's key or limited its rate (food_provider_unavailable)",
        content: errorContent,
      },
    },
  })

  app.openapi(searchFoodsRoute, async (c) => {
    if (foodSearches.length === 0) return c.json({ configured: false, foods: [] }, 200)
    const { query } = c.req.valid('query')
    // Side by side, each within its own 5 s timeout. No abort signal from the request: a search the
    // browser abandons for a newer keystroke would end as an AbortError, which errorHandler logs as
    // a 500. The calls are paid for anyway and end within their timeout.
    const answers = await Promise.allSettled(
      foodSearches.map((search) =>
        search({ text: query, limit: FOOD_SEARCH_LIMITS.results }, { userId: c.var.user.id }),
      ),
    )
    // One provider down leaves the others' foods. Every failure is logged once: errorHandler logs
    // the one a 503 answers with, this the rest.
    const failures = answers.flatMap((answer) =>
      answer.status === 'rejected' ? [answer.reason] : [],
    )
    const everyFailed = failures.length === answers.length
    for (const error of everyFailed ? failures.slice(1) : failures) {
      logger.error('food_provider_failed', { requestId: c.get('requestId'), error })
    }
    if (everyFailed) throw failures[0]
    const foods = answers.flatMap((answer) => (answer.status === 'fulfilled' ? answer.value : []))
    // Only what the meal form needs: never the provider's raw record.
    return c.json(
      {
        configured: true,
        foods: foods.map(
          ({ source, externalId, name, category, brand, imageUrl, basis, nutrients }) => ({
            source,
            externalId,
            name,
            category,
            brand,
            imageUrl,
            basis,
            nutrients,
          }),
        ),
      },
      200,
    )
  })
}
