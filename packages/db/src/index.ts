/**
 * Server-only database access for the Hono API: the Drizzle schema, a client factory, row types and
 * query operators. It connects to Postgres directly, so browser code must never import it.
 */
import type { bodyMeasurements, foods, mealItems, meals, userProfiles } from './schema'

// Consumers import operators from here and never declare drizzle-orm themselves: a second copy can
// drift to another version whose SQL and column types do not match this schema.
export {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  not,
  or,
  sql,
} from 'drizzle-orm'
export { createDb, type Database, type DbExecutor, type DbOptions, type Tx } from './client'
export * from './schema'

export type UserProfile = typeof userProfiles.$inferSelect
export type NewUserProfile = typeof userProfiles.$inferInsert
export type Food = typeof foods.$inferSelect
export type NewFood = typeof foods.$inferInsert
export type Meal = typeof meals.$inferSelect
export type NewMeal = typeof meals.$inferInsert
export type MealItem = typeof mealItems.$inferSelect
export type NewMealItem = typeof mealItems.$inferInsert
export type BodyMeasurement = typeof bodyMeasurements.$inferSelect
export type NewBodyMeasurement = typeof bodyMeasurements.$inferInsert
