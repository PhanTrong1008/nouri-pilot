import { OpenAPIHono } from '@hono/zod-openapi'
import type { Database } from '@nouri-pilot/db'
import type { FoodProvider } from '@nouri-pilot/nutrition'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { requestId } from 'hono/request-id'
import type { AppConfig } from './config/env'
import type { AppEnv } from './lib/app-env'
import type { Logger } from './lib/logger'
import { accessLog } from './middleware/access-log'
import { type AccessTokenVerifier, createAccessTokenVerifier, requireUser } from './middleware/auth'
import { errorHandler, notFound, payloadTooLarge, validationHook } from './middleware/errors'
import { createOpenFoodFactsSearch } from './modules/open-food-facts/search'
import { createUsdaSearch } from './modules/usda/search'
import { registerBodyMeasurementRoutes } from './routes/body-measurements'
import { registerDocsRoutes } from './routes/docs'
import { registerFoodRoutes } from './routes/foods'
import { registerGoalRoutes } from './routes/goals'
import { registerHealthRoutes } from './routes/health'
import { registerMeRoutes } from './routes/me'
import { registerMealRoutes } from './routes/meals'

/** Request body limit on /api/v1/*. server.ts sets Bun's hard cap above it. */
export const MAX_BODY_BYTES = 1024 * 1024

/**
 * Builds the HTTP application. Pure: it reads no environment variables, uses no Bun globals or console
 * and never listens; the caller injects config and logger, so Vitest (on Node) and the Bun entry
 * point (server.ts) run the same app. It opens no database connection either: server.ts creates the
 * pool and passes it in.
 *
 * Routes use full /api/v1 paths instead of basePath(), which would start an empty OpenAPI registry
 * and drop notFound().
 */
export function createApp({
  config,
  logger,
  db,
  verifyAccessToken = createAccessTokenVerifier(config.supabaseUrl),
  foodSearches = foodSearchesFrom(config),
}: {
  config: AppConfig
  logger: Logger
  /**
   * Postgres, from server.ts. Undefined when DATABASE_URL is unset: the meal, goal and body
   * measurement routes then answer 500.
   */
  db?: Database
  /** Defaults to the project's JWKS, fetched on the first authenticated request; tests inject one. */
  verifyAccessToken?: AccessTokenVerifier
  /**
   * One food search per provider the config sets up. Empty without any: the search route then
   * answers configured: false and calls nothing. Tests inject fakes.
   */
  foodSearches?: readonly FoodProvider['search'][]
}): OpenAPIHono<AppEnv> {
  const app = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })

  // '*' rather than '/api/*', so 404s and errors anywhere carry X-Request-Id too.
  app.use('*', requestId())
  app.use('*', accessLog(logger))
  app.use(
    '/api/*',
    cors({
      origin: config.webUrl,
      allowHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      exposeHeaders: ['X-Request-Id'],
      maxAge: 600,
    }),
  )
  app.use('/api/v1/*', bodyLimit({ maxSize: MAX_BODY_BYTES, onError: payloadTooLarge }))

  registerHealthRoutes(app)
  registerDocsRoutes(app)
  const authenticated = requireUser(verifyAccessToken)
  registerMeRoutes(app, { requireUser: authenticated })
  registerMealRoutes(app, { requireUser: authenticated, db })
  registerGoalRoutes(app, { requireUser: authenticated, db })
  registerBodyMeasurementRoutes(app, { requireUser: authenticated, db })
  registerFoodRoutes(app, { requireUser: authenticated, foodSearches, logger })

  app.notFound(notFound)
  app.onError(errorHandler(logger))
  return app
}

/**
 * USDA with USDA_API_KEY, then Open Food Facts with OPEN_FOOD_FACTS_CONTACT: generic foods are
 * listed before packaged products.
 */
function foodSearchesFrom(config: AppConfig): FoodProvider['search'][] {
  const searches: FoodProvider['search'][] = []
  if (config.usdaApiKey) searches.push(createUsdaSearch({ apiKey: config.usdaApiKey }))
  if (config.openFoodFactsContact) {
    searches.push(createOpenFoodFactsSearch({ contact: config.openFoodFactsContact }))
  }
  return searches
}
