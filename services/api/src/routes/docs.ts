import type { OpenAPIHono } from '@hono/zod-openapi'
import { Scalar } from '@scalar/hono-api-reference'
import packageJson from '../../package.json' with { type: 'json' }
import type { AppEnv } from '../lib/app-env'

const OPENAPI_PATH = '/api/v1/openapi.json'
// Pinned: by default Scalar loads whatever version the CDN currently serves as latest.
const SCALAR_BUNDLE = 'https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.85.0/esm.js'

export function registerDocsRoutes(app: OpenAPIHono<AppEnv>): void {
  // Documents every app.openapi() route. doc31 copies `openapi` verbatim, so the version is explicit.
  app.doc31(OPENAPI_PATH, {
    openapi: '3.1.0',
    info: {
      title: 'NouriPilot API',
      version: packageJson.version,
      description:
        'Public HTTP API of NouriPilot, your personal guide to smarter nutrition and fitness. ' +
        'Every error uses the ApiError envelope; its requestId matches the X-Request-Id header.',
    },
  })

  // Routes behind requireUser declare `security: [{ supabaseAuth: [] }]`.
  app.openAPIRegistry.registerComponent('securitySchemes', 'supabaseAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'A Supabase Auth access token of the signed-in user.',
  })

  app.get(
    '/api/v1/docs',
    Scalar({
      url: OPENAPI_PATH,
      pageTitle: 'NouriPilot API',
      bundle: SCALAR_BUNDLE,
      telemetry: false,
    }),
  )
}
