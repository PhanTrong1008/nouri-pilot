import { createRoute, type OpenAPIHono } from '@hono/zod-openapi'
import {
  MealInputSchema,
  MealListQuerySchema,
  MealListResponseSchema,
  MealParamsSchema,
  MealReplaceSchema,
  MealSchema,
} from '@nouri-pilot/contracts'
import type { Database } from '@nouri-pilot/db'
import type { MiddlewareHandler } from 'hono'
import type { AppEnv } from '../lib/app-env'
import {
  bodyErrors,
  commonErrors,
  errorContent,
  inputErrors,
  requireDatabase,
} from '../lib/database-routes'
import { findMeals } from '../lib/meal-read'
import { totalNutrition } from '../lib/meal-rules'
import { createMeal, deleteMeal, replaceMeal } from '../lib/meal-write'
import type { AuthEnv } from '../middleware/auth'

const notFound = {
  404: { description: 'No meal with this id belongs to the caller', content: errorContent },
}

export function registerMealRoutes(
  app: OpenAPIHono<AppEnv>,
  { requireUser, db }: { requireUser: MiddlewareHandler<AuthEnv>; db: Database | undefined },
): void {
  // Declared here rather than at module level because the auth middleware is injected.
  const listMealsRoute = createRoute({
    method: 'get',
    path: '/api/v1/meals',
    operationId: 'listMeals',
    tags: ['Meals'],
    summary: "The signed-in user's meals on one day",
    description:
      "Meals whose local date is `date`, each dated in the zone it was logged in, with their items and the day's totals. Unknown nutrient values are counted, never added as 0.",
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    request: { query: MealListQuerySchema },
    responses: {
      200: {
        description: 'The day',
        content: { 'application/json': { schema: MealListResponseSchema } },
      },
      ...commonErrors,
      ...inputErrors,
    },
  })
  const createMealRoute = createRoute({
    method: 'post',
    path: '/api/v1/meals',
    operationId: 'createMeal',
    tags: ['Meals'],
    summary: 'Log a meal',
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    // required: without it, a request with no Content-Type reaches the handler as {}.
    request: {
      body: { required: true, content: { 'application/json': { schema: MealInputSchema } } },
    },
    responses: {
      201: {
        description: 'The meal as stored',
        content: { 'application/json': { schema: MealSchema } },
      },
      ...commonErrors,
      ...inputErrors,
      ...bodyErrors,
    },
  })
  const replaceMealRoute = createRoute({
    method: 'put',
    path: '/api/v1/meals/{mealId}',
    operationId: 'replaceMeal',
    tags: ['Meals'],
    summary: 'Replace a meal and its whole item list',
    description:
      'Send the version you edited; when the meal has changed since, the answer is 409 conflict and nothing is written.',
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    request: {
      params: MealParamsSchema,
      body: { required: true, content: { 'application/json': { schema: MealReplaceSchema } } },
    },
    responses: {
      200: {
        description: 'The meal as stored',
        content: { 'application/json': { schema: MealSchema } },
      },
      ...commonErrors,
      ...inputErrors,
      ...notFound,
      409: { description: 'The meal changed after `version` was read', content: errorContent },
      ...bodyErrors,
    },
  })
  const deleteMealRoute = createRoute({
    method: 'delete',
    path: '/api/v1/meals/{mealId}',
    operationId: 'deleteMeal',
    tags: ['Meals'],
    summary: 'Delete a meal and its items',
    security: [{ supabaseAuth: [] }],
    middleware: requireUser,
    request: { params: MealParamsSchema },
    responses: { 204: { description: 'Deleted' }, ...commonErrors, ...inputErrors, ...notFound },
  })

  app.openapi(listMealsRoute, async (c) => {
    const { date } = c.req.valid('query')
    const meals = await findMeals(requireDatabase(db), c.var.user.id, { date })
    return c.json({ date, meals, totals: totalNutrition(meals.flatMap((meal) => meal.items)) }, 200)
  })
  app.openapi(createMealRoute, async (c) =>
    c.json(await createMeal(requireDatabase(db), c.var.user.id, c.req.valid('json')), 201),
  )
  app.openapi(replaceMealRoute, async (c) => {
    const { mealId } = c.req.valid('param')
    return c.json(
      await replaceMeal(requireDatabase(db), c.var.user.id, mealId, c.req.valid('json')),
      200,
    )
  })
  app.openapi(deleteMealRoute, async (c) => {
    await deleteMeal(requireDatabase(db), c.var.user.id, c.req.valid('param').mealId)
    return c.body(null, 204)
  })
}
