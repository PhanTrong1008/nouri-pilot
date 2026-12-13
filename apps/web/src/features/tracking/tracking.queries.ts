import {
  type BodyMeasurementInput,
  BodyMeasurementListResponseSchema,
  BodyMeasurementSchema,
  type GoalsInput,
  GoalsSchema,
} from '@nouri-pilot/contracts'
import { z } from 'zod'
import { apiGet, apiSend } from '@/lib/api-client'

// The signed-in user's goals and body measurements on the NouriPilot API. Pages reach them through
// tracking-source.ts, so the demo's in-memory store can stand in for the API.

export function readGoals(signal?: AbortSignal) {
  return apiGet('/api/v1/goals', GoalsSchema, signal)
}

/** Replaces every goal: a goal sent as null is cleared. */
export function replaceGoals(input: GoalsInput) {
  return apiSend('PUT', '/api/v1/goals', GoalsSchema, input)
}

/** Every check-in, newest first. */
export function readBodyMeasurements(signal?: AbortSignal) {
  return apiGet('/api/v1/body-measurements', BodyMeasurementListResponseSchema, signal)
}

/** Creates or replaces the check-in on `date`. */
export function saveBodyMeasurement(date: string, input: BodyMeasurementInput) {
  return apiSend('PUT', `/api/v1/body-measurements/${date}`, BodyMeasurementSchema, input)
}

export function deleteBodyMeasurement(date: string) {
  return apiSend('DELETE', `/api/v1/body-measurements/${date}`, z.undefined())
}
