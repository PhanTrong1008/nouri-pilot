import { demoTracking } from '@/features/demo/demo-fixtures'

/** One day's hydration and steps. NouriPilot does not track these yet; the demo does. */
export type DailyMetrics = {
  waterMl: number
  waterGoalMl: number
  steps: number
  stepsGoal: number
}

/** One recorded activity. Workouts are planned; only the demo has them. */
export type ActivityEntry = {
  id: string
  name: string
  minutes: number
  /** Energy spent, shown apart from the calorie goal: remaining calories never add it back. */
  energyKcal: number
}

/**
 * What a day page shows beyond meals, goals and body measurements (tracking-source.ts has those).
 * null means NouriPilot does not track it yet.
 */
export type DayTracking = {
  metrics: DailyMetrics | null
  activity: readonly ActivityEntry[] | null
}

export function dayTracking(demo: boolean | undefined, date: string): DayTracking {
  return demo ? demoTracking(date) : { metrics: null, activity: null }
}
