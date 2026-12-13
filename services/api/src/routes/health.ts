import { createRoute, type OpenAPIHono } from '@hono/zod-openapi'
import { ApiErrorSchema, type HealthResponse, HealthResponseSchema } from '@nouri-pilot/contracts'
import type { AppEnv } from '../lib/app-env'

// Route configs are separate consts: createRoute() inlined into app.openapi() widens literal types.
const healthRoute = createRoute({
  method: 'get',
  path: '/api/v1/health',
  operationId: 'getHealth',
  tags: ['System'],
  summary: 'Liveness check',
  description:
    'Reports that the API process is serving requests. It never checks the database, the AI service or nutrition providers.',
  responses: {
    200: {
      description: 'The API process is up',
      content: { 'application/json': { schema: HealthResponseSchema } },
    },
    500: {
      description: 'Unexpected server error',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
})

// Annotated: with more than one declared response, c.json() cannot infer the literal types from
// the route, and 'ok' would widen to string.
const healthy: HealthResponse = { status: 'ok', service: 'nouri-pilot-api' }

export function registerHealthRoutes(app: OpenAPIHono<AppEnv>): void {
  app.openapi(healthRoute, (c) => c.json(healthy, 200))
}
