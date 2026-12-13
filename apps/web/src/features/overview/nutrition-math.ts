import type { MealListResponse, NutrientTotal, NutritionTotals } from '@nouri-pilot/contracts'
import { isLoggableDate } from '@/features/day/week'
import { formatAmount, isUnknownTotal, shownAmount } from '@/features/meals/meal-values'

// The overview's arithmetic, kept apart from the components so it is unit tested. A total with
// unknownItems above 0 is a lower bound (unknown values are never added as 0), and every label
// built from one says so.

/** 'at least 62 g' while some foods have no value for it, else '62 g'; 'Unknown' if nothing is. */
export function amountLabel(total: NutrientTotal, unit: string): string {
  if (isUnknownTotal(total, unit)) return 'Unknown'
  return `${total.unknownItems > 0 ? 'at least ' : ''}${formatAmount(total.sum, unit)}`
}

/** One nutrient eaten against its daily goal. */
export type GoalProgress = {
  /** The share of the goal eaten, clamped to 0..1: only the visual track stops at the goal. */
  fraction: number
  /**
   * goal - eaten as shown (see shownAmount), below 0 when over. Activity is shown apart and never
   * added back.
   */
  remaining: number
  over: boolean
  /** Some foods have no value, so eaten is a lower bound and remaining an upper bound. */
  lowerBound: boolean
}

export function goalProgress(eaten: NutrientTotal, goal: number, unit: string): GoalProgress {
  // From the shown figures, so eaten and remaining add up to the goal on screen, and an overage too
  // small to show never reads '0 g over'. The outer rounding drops float noise such as 57.70000001.
  const remaining = shownAmount(shownAmount(goal, unit) - shownAmount(eaten.sum, unit), unit)
  return {
    fraction: goal > 0 ? Math.min(Math.max(eaten.sum / goal, 0), 1) : 1,
    remaining,
    over: remaining < 0,
    lowerBound: eaten.unknownItems > 0,
  }
}

/** '580 kcal left' or '120 kcal over'; from a lower bound, 'at most … left' or 'at least … over'. */
export function remainingLabel(
  { remaining, over, lowerBound }: GoalProgress,
  unit: string,
): string {
  if (over) return `${lowerBound ? 'at least ' : ''}${formatAmount(-remaining, unit)} over`
  return `${lowerBound ? 'at most ' : ''}${formatAmount(remaining, unit)} left`
}

/**
 * logged: has meals. empty: none, on or before today. upcoming: none yet, after today.
 * unavailable: outside MEAL_LIMITS, where the API takes no meals.
 */
export type DayStatus = 'logged' | 'empty' | 'upcoming' | 'unavailable'

/** A day of a week: only a logged day has totals. */
export type WeekDay =
  | { date: string; status: 'logged'; totals: NutritionTotals }
  | { date: string; status: Exclude<DayStatus, 'logged'>; totals: null }

/** Classifies one day of a week from its list (undefined for a day that was not read). */
export function weekDay(date: string, today: string, list: MealListResponse | undefined): WeekDay {
  if (!isLoggableDate(date)) return { date, status: 'unavailable', totals: null }
  if (list && list.meals.length > 0) return { date, status: 'logged', totals: list.totals }
  return { date, status: date <= today ? 'empty' : 'upcoming', totals: null }
}

export type WeekSummary = {
  /** Days with meals. */
  logged: number
  /** Days that count so far: logged and empty ones. Upcoming and unavailable days do not. */
  counted: number
  /** The week contains today, so it is still going on. */
  soFar: boolean
  /** Summed over the logged days. */
  totals: NutritionTotals
  /** Per logged day: days without meals are left out. null when no day has meals. */
  averages: NutritionTotals | null
  /** Logged days whose known calories, as shown, exceed the daily goal; null without a goal. */
  overGoal: { goalKcal: number; days: number; lowerBound: boolean } | null
}

function sumOf(days: readonly NutritionTotals[], nutrient: keyof NutritionTotals): NutrientTotal {
  return {
    sum: days.reduce((sum, day) => sum + day[nutrient].sum, 0),
    unknownItems: days.reduce((count, day) => count + day[nutrient].unknownItems, 0),
  }
}

export function summarizeWeek(
  days: readonly WeekDay[],
  today: string,
  goalKcal: number | null,
): WeekSummary {
  const logged = days.flatMap((day) => (day.status === 'logged' ? [day.totals] : []))
  const total = (nutrient: keyof NutritionTotals) => sumOf(logged, nutrient)
  const totals = {
    energyKcal: total('energyKcal'),
    proteinG: total('proteinG'),
    carbohydrateG: total('carbohydrateG'),
    fatG: total('fatG'),
  }
  const perDay = ({ sum, unknownItems }: NutrientTotal) => ({
    sum: sum / logged.length,
    unknownItems,
  })

  return {
    logged: logged.length,
    counted: days.filter(({ status }) => status === 'logged' || status === 'empty').length,
    soFar: days.some(({ date }) => date === today),
    totals,
    averages:
      logged.length === 0
        ? null
        : {
            energyKcal: perDay(totals.energyKcal),
            proteinG: perDay(totals.proteinG),
            carbohydrateG: perDay(totals.carbohydrateG),
            fatG: perDay(totals.fatG),
          },
    overGoal: goalKcal === null ? null : daysOverGoal(logged, goalKcal),
  }
}

/**
 * Judges each logged day as its Remaining figure is (goalProgress), from the calories it shows, so a
 * day that reads 2,000 kcal is never counted over a 2,000 kcal goal.
 */
function daysOverGoal(logged: readonly NutritionTotals[], goalKcal: number) {
  const progress = logged.map(({ energyKcal }) => goalProgress(energyKcal, goalKcal, 'kcal'))
  return {
    goalKcal,
    days: progress.filter(({ over }) => over).length,
    // A day under the goal on what is known may still be over it once its unknowns count.
    lowerBound: progress.some(({ over, lowerBound }) => lowerBound && !over),
  }
}

/** '5 of 7', or '3 of 3 so far' in the current week. */
export function daysLoggedLabel({ logged, counted, soFar }: WeekSummary): string {
  return `${logged} of ${counted}${soFar ? ' so far' : ''}`
}

/** The week in one sentence, for readers who skip the chart. */
export function weekSentence({ logged, counted, soFar, averages, overGoal }: WeekSummary): string {
  if (counted === 0) return 'This week has not started yet.'
  if (!averages) return soFar ? 'No meals logged yet this week.' : 'No meals logged this week.'

  const days = `${logged} of ${counted} ${counted === 1 ? 'day' : 'days'}${soFar ? ' so far' : ''}`
  const sentence = isUnknownTotal(averages.energyKcal, 'kcal')
    ? `You logged meals on ${days}, but their calories are unknown.`
    : `You logged meals on ${days}, averaging ${amountLabel(averages.energyKcal, 'kcal')} on those days.`
  if (!overGoal) return sentence

  const goal = `the ${formatAmount(overGoal.goalKcal, 'kcal')} daily goal`
  if (overGoal.days === 0) {
    return `${sentence} ${overGoal.lowerBound ? 'None is known to have gone' : 'None went'} over ${goal}.`
  }
  return `${sentence} ${overGoal.lowerBound ? 'At least ' : ''}${overGoal.days} of them went over ${goal}.`
}
