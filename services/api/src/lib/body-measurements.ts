import type { BodyMeasurement, BodyMeasurementInput } from '@nouri-pilot/contracts'
import {
  and,
  bodyMeasurements,
  type Database,
  type DbExecutor,
  desc,
  eq,
  userProfiles,
} from '@nouri-pilot/db'
import { AppError } from './errors'

/** The columns, named as in the contract. */
const measurementColumns = {
  date: bodyMeasurements.measuredOn,
  weightKg: bodyMeasurements.weightKg,
  heightCm: bodyMeasurements.heightCm,
  bodyFatPercent: bodyMeasurements.bodyFatPercent,
  bustCm: bodyMeasurements.bustCm,
  waistCm: bodyMeasurements.waistCm,
  hipsCm: bodyMeasurements.hipsCm,
}

/**
 * Every check-in of the caller, newest first.
 * shortcut: no paging. One check-in a day is at most 366 rows a year; page by date when several
 * years of them make the list slow.
 */
export function findBodyMeasurements(db: DbExecutor, userId: string): Promise<BodyMeasurement[]> {
  return db
    .select(measurementColumns)
    .from(bodyMeasurements)
    .where(eq(bodyMeasurements.userId, userId))
    .orderBy(desc(bodyMeasurements.measuredOn))
}

/**
 * Saves the caller's check-in for `date`, replacing any earlier one that day, and returns it as
 * stored. The first one also creates the user's profile row, which user_id references.
 */
export function saveBodyMeasurement(
  db: Database,
  userId: string,
  date: string,
  input: BodyMeasurementInput,
): Promise<BodyMeasurement> {
  const values = {
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    bodyFatPercent: input.bodyFatPercent,
    bustCm: input.bustCm,
    waistCm: input.waistCm,
    hipsCm: input.hipsCm,
  }
  return db.transaction(async (tx) => {
    // As in createMeal: ON CONFLICT DO NOTHING, so two first writes racing each other both succeed.
    await tx.insert(userProfiles).values({ id: userId }).onConflictDoNothing()
    const [row] = await tx
      .insert(bodyMeasurements)
      .values({ userId, measuredOn: date, ...values })
      .onConflictDoUpdate({
        target: [bodyMeasurements.userId, bodyMeasurements.measuredOn],
        set: values,
      })
      .returning(measurementColumns)
    if (!row) throw new Error('The body measurement upsert returned no row')
    return row
  })
}

/** Deletes the caller's check-in for `date`. 404 when the caller has none that day. */
export async function deleteBodyMeasurement(
  db: DbExecutor,
  userId: string,
  date: string,
): Promise<void> {
  const deleted = await db
    .delete(bodyMeasurements)
    .where(and(eq(bodyMeasurements.userId, userId), eq(bodyMeasurements.measuredOn, date)))
    .returning({ date: bodyMeasurements.measuredOn })
  if (deleted.length === 0) {
    throw new AppError('not_found', 404, 'No body measurement on this date')
  }
}
