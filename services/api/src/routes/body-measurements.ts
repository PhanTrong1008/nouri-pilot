import { createRoute, type OpenAPIHono } from '@hono/zod-openapi'
import {
  BodyMeasurementInputSchema,
  BodyMeasurementListResponseSchema,
  BodyMeasurementParamsSchema,
  BodyMeasurementSchema,
} from '@nouri-pilot/contracts'
import type { Database } from '@nouri-pilot/db'
import type { MiddlewareHandler } from 'hono'
import type { AppEnv } from '../lib/app-env'
import {
  deleteBodyMeasurement,
  findBodyMeasurements,
  saveBodyMeasurement,
} from '../lib/body-measurements'
import {
  bodyErrors,
  commonErrors,
  errorContent,
  inputErrors,
  requireDatabase,
} from '../lib/database-routes'
import type { AuthEnv } from '../middleware/auth'

export function registerBodyMeasurementRoutes(
  app: OpenAPIHono<AppEnv>,
  { requireUser, db }: { requireUser: MiddlewareHandler<AuthEnv>; db: Database | undefined },
): void {
  // Declared here rather than at module level because the auth middleware is injected. The day is
  // a check-in's key, in the path: one check-in per day, so PUT creates or replaces it.
  const listRoute = createRoute({
    method: 'get',
    path: '/api/v1/body-measurements',
    operationId: 'listBodyMeasurements',
    tags: ['Body'],
    summary: "The signed-in user's body measurements",
    description:
      'Every check-in, newest first: weight in kg, height and girths in cm, body fat in percent, each null when not measured that day.',
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    responses: {
      200: {
        description: 'The check-ins, newest first',
        content: { 'application/json': { schema: BodyMeasurementListResponseSchema } },
      },
      ...commonErrors,
    },
  })
  const saveRoute = createRoute({
    method: 'put',
    path: '/api/v1/body-measurements/{date}',
    operationId: 'saveBodyMeasurement',
    tags: ['Body'],
    summary: "Save the signed-in user's body measurements for a day",
    description:
      "Creates the day's check-in, or replaces it: a value sent as null was not measured that day. At least one value is required.",
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    request: {
      params: BodyMeasurementParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: BodyMeasurementInputSchema } },
      },
    },
    responses: {
      200: {
        description: 'The check-in as stored',
        content: { 'application/json': { schema: BodyMeasurementSchema } },
      },
      ...commonErrors,
      ...inputErrors,
      ...bodyErrors,
    },
  })
  const deleteRoute = createRoute({
    method: 'delete',
    path: '/api/v1/body-measurements/{date}',
    operationId: 'deleteBodyMeasurement',
    tags: ['Body'],
    summary: "Delete the signed-in user's body measurements for a day",
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    request: { params: BodyMeasurementParamsSchema },
    responses: {
      204: { description: 'Deleted' },
      ...commonErrors,
      ...inputErrors,
      404: { description: 'The caller has no check-in on this day', content: errorContent },
    },
  })

  app.openapi(listRoute, async (c) =>
    c.json({ measurements: await findBodyMeasurements(requireDatabase(db), c.var.user.id) }, 200),
  )
  app.openapi(saveRoute, async (c) =>
    c.json(
      await saveBodyMeasurement(
        requireDatabase(db),
        c.var.user.id,
        c.req.valid('param').date,
        c.req.valid('json'),
      ),
      200,
    ),
  )
  app.openapi(deleteRoute, async (c) => {
    await deleteBodyMeasurement(requireDatabase(db), c.var.user.id, c.req.valid('param').date)
    return c.body(null, 204)
  })
}
