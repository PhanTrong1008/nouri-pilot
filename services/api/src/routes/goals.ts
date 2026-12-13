import { createRoute, type OpenAPIHono } from '@hono/zod-openapi'
import { GoalsInputSchema, GoalsSchema } from '@nouri-pilot/contracts'
import type { Database } from '@nouri-pilot/db'
import type { MiddlewareHandler } from 'hono'
import type { AppEnv } from '../lib/app-env'
import { bodyErrors, commonErrors, inputErrors, requireDatabase } from '../lib/database-routes'
import { findGoals, saveGoals } from '../lib/goals'
import type { AuthEnv } from '../middleware/auth'

export function registerGoalRoutes(
  app: OpenAPIHono<AppEnv>,
  { requireUser, db }: { requireUser: MiddlewareHandler<AuthEnv>; db: Database | undefined },
): void {
  // Declared here rather than at module level because the auth middleware is injected.
  const getGoalsRoute = createRoute({
    method: 'get',
    path: '/api/v1/goals',
    operationId: 'getGoals',
    tags: ['Goals'],
    summary: "The signed-in user's goals",
    description:
      'Daily energy, protein, carbohydrate and fat, and a target weight, each null when not set. A user who has set none gets every goal null. The same goals apply to every day.',
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    responses: {
      200: {
        description: 'The goals as stored',
        content: { 'application/json': { schema: GoalsSchema } },
      },
      ...commonErrors,
    },
  })
  const replaceGoalsRoute = createRoute({
    method: 'put',
    path: '/api/v1/goals',
    operationId: 'replaceGoals',
    tags: ['Goals'],
    summary: "Replace the signed-in user's goals",
    description:
      'Saves every goal at once: a goal sent as null is cleared. Goals are targets the user chose, never advice.',
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    request: {
      body: { required: true, content: { 'application/json': { schema: GoalsInputSchema } } },
    },
    responses: {
      200: {
        description: 'The goals as stored',
        content: { 'application/json': { schema: GoalsSchema } },
      },
      ...commonErrors,
      ...inputErrors,
      ...bodyErrors,
    },
  })

  app.openapi(getGoalsRoute, async (c) =>
    c.json(await findGoals(requireDatabase(db), c.var.user.id), 200),
  )
  app.openapi(replaceGoalsRoute, async (c) =>
    c.json(await saveGoals(requireDatabase(db), c.var.user.id, c.req.valid('json')), 200),
  )
}
