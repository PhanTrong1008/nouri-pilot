import { MEAL_LIMITS } from '@nouri-pilot/contracts'
import { shiftDate } from '@/features/meals/meal-values'

/** The Monday-to-Sunday week (ISO 8601) that contains `date`, as seven YYYY-MM-DD days. */
export function weekOf(date: string): string[] {
  // Parsed as UTC midnight, so getUTCDay names the calendar day itself (0 is Sunday).
  const daysSinceMonday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
  const monday = shiftDate(date, -daysSinceMonday)
  return Array.from({ length: 7 }, (_, index) => shiftDate(monday, index))
}

/** Whether meals can be logged on `date`: the API accepts only days inside MEAL_LIMITS. */
export function isLoggableDate(date: string): boolean {
  return date >= MEAL_LIMITS.firstDate && date <= MEAL_LIMITS.lastDate
}
