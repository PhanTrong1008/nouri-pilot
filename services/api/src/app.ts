import { OpenAPIHono } from '@hono/zod-openapi'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { requestId } from 'hono/request-id'
import type { AppConfig } from './config/env'
import type { AppEnv } from './lib/app-env'
import type { Logger } from './lib/logger'
import { accessLog } from './middleware/access-log'
import { errorHandler, notFound, payloadTooLarge, validationHook } from './middleware/errors'
import { registerDocsRoutes } from './routes/docs'
import { registerHealthRoutes } from './routes/health'

/** Request body limit on /api/v1/*. server.ts sets Bun's hard cap above it. */
export const MAX_BODY_BYTES = 1024 * 1024

/**
 * Builds the HTTP application. Pure: it reads no environment variables, uses no Bun globals or console
 * and never listens; the caller injects config and logger, so Vitest (on Node) and the Bun entry
 * point (server.ts) run the same app.
 *
 * Routes use full /api/v1 paths instead of basePath(), which would start an empty OpenAPI registry
 * and drop notFound().
 */
export function createApp({
  config,
  logger,
}: {
  config: AppConfig
  logger: Logger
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

  app.notFound(notFound)
  app.onError(errorHandler(logger))
  return app
}
