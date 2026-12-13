import { randomUUID } from 'node:crypto'
import type { Meal, MealInput, MealItemInput, MealReplace } from '@nouri-pilot/contracts'
import {
  and,
  type Database,
  type DbExecutor,
  eq,
  mealItems,
  meals,
  type NewMealItem,
  sql,
  type Tx,
  userProfiles,
} from '@nouri-pilot/db'
import { AppError } from './errors'
import { findMeals, mealVersion } from './meal-read'

const mealNotFound = () => new AppError('not_found', 404, 'Meal not found')

/**
 * Logs a meal with its items in one transaction and returns it as stored. The first meal also
 * creates the user's profile row, which meals.user_id references.
 */
export function createMeal(db: Database, userId: string, input: MealInput): Promise<Meal> {
  return db.transaction(async (tx) => {
    // ON CONFLICT DO NOTHING: two first meals racing each other both succeed.
    // shortcut: a still-valid access token of a deleted auth user fails this foreign key (23503) and
    // gets a logged 500, not a 401. Map user_profiles_id_users_id_fk to 401 if it shows up in logs.
    await tx.insert(userProfiles).values({ id: userId }).onConflictDoNothing()
    const mealId = randomUUID()
    await tx.insert(meals).values({
      id: mealId,
      userId,
      mealType: input.mealType,
      timezone: input.timezone,
      eatenAt: eatenAt(input),
    })
    await tx.insert(mealItems).values(itemRows(mealId, input.items))
    return readMeal(tx, userId, mealId)
  })
}

/**
 * Replaces a meal's fields and its whole item list, but only from the version the client edited:
 * a stale version is a 409 and nothing is written, so a stale editor never deletes items it did not
 * see. Another user's meal is a 404, exactly like a missing one (never a 409, which would reveal it).
 */
export function replaceMeal(
  db: Database,
  userId: string,
  mealId: string,
  input: MealReplace,
): Promise<Meal> {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(meals)
      .set({
        mealType: input.mealType,
        timezone: input.timezone,
        eatenAt: eatenAt(input),
        // The database clock, to the microsecond, rather than $onUpdate's JS Date (milliseconds, and
        // each API instance's own clock): the version must change on every write.
        updatedAt: sql`now()`,
      })
      .where(and(eq(meals.id, mealId), eq(meals.userId, userId), eq(mealVersion, input.version)))
      .returning({ id: meals.id })
    if (!updated) {
      const [current] = await tx
        .select({ id: meals.id })
        .from(meals)
        .where(and(eq(meals.id, mealId), eq(meals.userId, userId)))
      throw current
        ? new AppError(
            'conflict',
            409,
            'This meal has changed since you opened it. Open it again to see the latest version, then repeat your edit.',
          )
        : mealNotFound()
    }
    // The user-scoped UPDATE above matched and holds the meal's row lock until commit, so these
    // statements only touch the caller's meal.
    await tx.delete(mealItems).where(eq(mealItems.mealId, mealId))
    await tx.insert(mealItems).values(itemRows(mealId, input.items))
    return readMeal(tx, userId, mealId)
  })
}

/**
 * Deletes the caller's meal; its items go with it (ON DELETE CASCADE).
 * shortcut: no version precondition, so a delete from a stale view (another tab or device edited the
 * meal since) still removes it. Take the version and answer 409 conflict like PUT once editing on
 * several devices matters.
 */
export async function deleteMeal(db: DbExecutor, userId: string, mealId: string): Promise<void> {
  const deleted = await db
    .delete(meals)
    .where(and(eq(meals.id, mealId), eq(meals.userId, userId)))
    .returning({ id: meals.id })
  if (deleted.length === 0) throw mealNotFound()
}

/**
 * The instant, computed by Postgres from the wall clock in the meal's zone.
 * shortcut: a zone that Intl knows but this database's tzdata does not fails with 22023, a logged
 * 500. Map 22023 to validation_failed if it ever shows up.
 */
function eatenAt(input: MealInput) {
  return sql`(${input.localDate}::date + ${input.localTime}::time) at time zone ${input.timezone}::text`
}

/**
 * Rows for a meal's complete item list, written by user input (nutritionSource user_entered).
 * shortcut: items keep entry order because each write gives them ascending random ids and reads
 * ORDER BY id (Postgres orders uuid values like a JS string sort). That holds only while every write
 * replaces the whole list; add a position column when items are written one at a time or reordered.
 */
function itemRows(mealId: string, items: readonly MealItemInput[]): NewMealItem[] {
  const ids = items.map(() => randomUUID()).sort()
  return items.map((item, index) => ({
    ...item,
    id: ids[index],
    mealId,
    nutritionSource: 'user_entered',
  }))
}

async function readMeal(tx: Tx, userId: string, mealId: string): Promise<Meal> {
  const [meal] = await findMeals(tx, userId, { mealId })
  if (!meal) throw new Error('A meal written in this transaction could not be read back')
  return meal
}
