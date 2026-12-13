import type { Goals, GoalsInput } from '@nouri-pilot/contracts'
import { type DbExecutor, eq, userProfiles } from '@nouri-pilot/db'

/** The goal columns, named as in the contract. Never the whole profile row. */
const goalColumns = {
  energyKcal: userProfiles.energyGoalKcal,
  proteinG: userProfiles.proteinGoalG,
  carbohydrateG: userProfiles.carbohydrateGoalG,
  fatG: userProfiles.fatGoalG,
  weightKg: userProfiles.weightGoalKg,
}

/**
 * The caller's goals. Every goal is null for a user who has set none, including one with no profile
 * row yet: reading never creates the row.
 */
export async function findGoals(db: DbExecutor, userId: string): Promise<Goals> {
  const [row] = await db.select(goalColumns).from(userProfiles).where(eq(userProfiles.id, userId))
  return (
    row ?? { energyKcal: null, proteinG: null, carbohydrateG: null, fatG: null, weightKg: null }
  )
}

/**
 * Replaces the caller's goals and returns them as stored. One upsert, so it also creates the
 * profile row of a user who has written nothing yet; it never touches the row's other columns.
 * shortcut: last write wins. Two tabs saving goals at once keep the later save; add a version, as
 * meals have, if goals ever gain more than one editor.
 */
export async function saveGoals(db: DbExecutor, userId: string, input: GoalsInput): Promise<Goals> {
  const goals = {
    energyGoalKcal: input.energyKcal,
    proteinGoalG: input.proteinG,
    carbohydrateGoalG: input.carbohydrateG,
    fatGoalG: input.fatG,
    weightGoalKg: input.weightKg,
  }
  const [row] = await db
    .insert(userProfiles)
    .values({ id: userId, ...goals })
    .onConflictDoUpdate({ target: userProfiles.id, set: goals })
    .returning(goalColumns)
  if (!row) throw new Error('The goals upsert returned no row')
  return row
}
