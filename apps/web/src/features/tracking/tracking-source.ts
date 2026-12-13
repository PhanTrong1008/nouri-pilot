import type {
  BodyMeasurement,
  BodyMeasurementInput,
  Goals,
  GoalsInput,
} from '@nouri-pilot/contracts'
import { queryOptions } from '@tanstack/react-query'
import { demoStore } from '@/features/demo/demo-store'
import {
  deleteBodyMeasurement,
  readBodyMeasurements,
  readGoals,
  replaceGoals,
  saveBodyMeasurement,
} from '@/features/tracking/tracking.queries'

function read<T>(queryKey: readonly string[], queryFn: (signal: AbortSignal) => Promise<T>) {
  return queryOptions({ queryKey, queryFn: ({ signal }) => queryFn(signal) })
}

/**
 * Where pages read and write goals and body measurements: the signed-in account, through the
 * NouriPilot API, or the demo's in-memory store. Like MealSource, both speak the API's contract
 * types, so components never branch on which one they have. A write invalidates its query's key.
 */
export type TrackingSource = {
  goals: ReturnType<typeof read<Goals>>
  /** Replaces every goal: a goal sent as null is cleared, so send the ones kept too. */
  saveGoals: (input: GoalsInput) => Promise<Goals>
  /** Every check-in, newest first. */
  measurements: ReturnType<typeof read<{ measurements: BodyMeasurement[] }>>
  /** Creates or replaces the check-in on `date`: a value left null was not measured that day. */
  saveMeasurement: (date: string, input: BodyMeasurementInput) => Promise<BodyMeasurement>
  removeMeasurement: (date: string) => Promise<void>
}

const accountSource: TrackingSource = {
  goals: read(['goals'], readGoals),
  saveGoals: replaceGoals,
  measurements: read(['body-measurements'], readBodyMeasurements),
  saveMeasurement: saveBodyMeasurement,
  removeMeasurement: deleteBodyMeasurement,
}

const demoSource: TrackingSource = {
  goals: read(['demo', 'goals'], async () => demoStore().goals()),
  saveGoals: async (input) => demoStore().saveGoals(input),
  measurements: read(['demo', 'body-measurements'], async () => demoStore().measurements()),
  saveMeasurement: async (date, input) => demoStore().saveMeasurement(date, input),
  removeMeasurement: async (date) => demoStore().removeMeasurement(date),
}

export function trackingSource(demo: boolean | undefined): TrackingSource {
  return demo ? demoSource : accountSource
}
