import type { Meal } from '@nouri-pilot/contracts'
import { and, asc, type DbExecutor, eq, mealItems, meals, sql } from '@nouri-pilot/db'

/**
 * The meal's version: updated_at in UTC to the microsecond, formatted by Postgres. A JS Date keeps
 * only milliseconds, while a row's first updated_at (now()) has microseconds, so the token is never
 * parsed in JavaScript; PUT compares it with this same expression.
 */
export const mealVersion = sql<string>`to_char(${meals.updatedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`

/**
 * The caller's meals on one local day, or the caller's meal with this id ([] when none), with their
 * items. One query; userId is in its WHERE, so another user's meal is never read.
 */
export async function findMeals(
  db: DbExecutor,
  userId: string,
  filter: { date: string } | { mealId: string },
): Promise<Meal[]> {
  const rows = await db
    .select({
      meal: {
        id: meals.id,
        mealType: meals.mealType,
        eatenAt: meals.eatenAt,
        timezone: meals.timezone,
        localDate: meals.localDate,
        // The expression the generated local_date uses, so the date and the time always agree.
        localTime: sql<string>`to_char(${meals.eatenAt} at time zone ${meals.timezone}, 'HH24:MI')`,
        version: mealVersion,
      },
      item: {
        id: mealItems.id,
        description: mealItems.description,
        quantity: mealItems.quantity,
        unit: mealItems.unit,
        energyKcal: mealItems.energyKcal,
        proteinG: mealItems.proteinG,
        carbohydrateG: mealItems.carbohydrateG,
        fatG: mealItems.fatG,
        nutritionSource: mealItems.nutritionSource,
      },
    })
    .from(meals)
    .leftJoin(mealItems, eq(mealItems.mealId, meals.id))
    .where(
      and(
        eq(meals.userId, userId),
        'date' in filter ? eq(meals.localDate, filter.date) : eq(meals.id, filter.mealId),
      ),
    )
    // Item ids ascend in entry order (see itemRows in meal-write.ts).
    .orderBy(asc(meals.eatenAt), asc(meals.id), asc(mealItems.id))

  const byId = new Map<string, Meal>() // keeps insertion order
  for (const { meal, item } of rows) {
    let entry = byId.get(meal.id)
    if (!entry) {
      entry = { ...meal, eatenAt: meal.eatenAt.toISOString(), items: [] }
      byId.set(meal.id, entry)
    }
    if (item) entry.items.push(item)
  }
  return [...byId.values()]
}
