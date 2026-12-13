import { createRoute, type OpenAPIHono } from '@hono/zod-openapi'
import { ApiErrorSchema, MeResponseSchema } from '@nouri-pilot/contracts'
import type { MiddlewareHandler } from 'hono'
import type { AppEnv } from '../lib/app-env'
import type { AuthEnv } from '../middleware/auth'

const errorContent = { 'application/json': { schema: ApiErrorSchema } }

export function registerMeRoutes(
  app: OpenAPIHono<AppEnv>,
  { requireUser }: { requireUser: MiddlewareHandler<AuthEnv> },
): void {
  // Declared here rather than at module level because the auth middleware is injected.
  const meRoute = createRoute({
    method: 'get',
    path: '/api/v1/me',
    operationId: 'getMe',
    tags: ['Account'],
    summary: 'The signed-in user',
    description:
      'Returns the user of the verified Supabase access token. It reads no database row.',
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    responses: {
      200: {
        description: 'The signed-in user',
        content: { 'application/json': { schema: MeResponseSchema } },
      },
      401: { description: 'Missing, invalid or expired access token', content: errorContent },
      500: { description: 'Unexpected server error', content: errorContent },
    },
  })

  app.openapi(meRoute, (c) => c.json(c.var.user, 200))
}
