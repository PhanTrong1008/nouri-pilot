import {
  type MealInput,
  MealListResponseSchema,
  type MealReplace,
  MealSchema,
} from '@nouri-pilot/contracts'
import { z } from 'zod'
import { apiGet, apiSend } from '@/lib/api-client'

/** The signed-in user's meals on the NouriPilot API. Pages reach them through meal-source.ts. */
export const mealQueries = {
  /** Every account meal query starts with this key. */
  all: () => ['meals'] as const,
}

/** One local day: its meals and totals. */
export function readDay(date: string, signal?: AbortSignal) {
  return apiGet(`/api/v1/meals?${new URLSearchParams({ date })}`, MealListResponseSchema, signal)
}

export function createMeal(input: MealInput) {
  return apiSend('POST', '/api/v1/meals', MealSchema, input)
}

/** `input.version` is the version the edit started from; a stale one rejects with code conflict. */
export function replaceMeal(mealId: string, input: MealReplace) {
  return apiSend('PUT', `/api/v1/meals/${mealId}`, MealSchema, input)
}

export function deleteMeal(mealId: string) {
  return apiSend('DELETE', `/api/v1/meals/${mealId}`, z.undefined())
}
