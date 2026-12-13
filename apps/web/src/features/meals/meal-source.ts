import type {
  FoodSearchResponse,
  Meal,
  MealInput,
  MealListResponse,
  MealReplace,
} from '@nouri-pilot/contracts'
import { queryOptions } from '@tanstack/react-query'
import { demoStore, searchDemoFoods } from '@/features/demo/demo-store'
import { searchFoods } from '@/features/foods/foods.queries'
import {
  createMeal,
  deleteMeal,
  mealQueries,
  readDay,
  replaceMeal,
} from '@/features/meals/meals.queries'

function dayOptions(
  key: readonly string[],
  date: string,
  read: (signal: AbortSignal) => Promise<MealListResponse>,
) {
  return queryOptions({ queryKey: [...key, 'list', date], queryFn: ({ signal }) => read(signal) })
}

function foodSearchOptions(
  key: readonly string[],
  query: string,
  search: () => Promise<FoodSearchResponse>,
) {
  return queryOptions({
    // The API folds case and spaces the same way, so equal keys always mean the same provider
    // queries. The request still sends the text as typed.
    queryKey: [...key, query.toLowerCase().replace(/\s+/g, ' ')],
    // No signal, so TanStack never aborts an abandoned search: the API calls its providers anyway
    // (it never forwards the abort); its answer lands in the session cache instead of a second call.
    queryFn: () => search(),
    // Every user shares the server's provider limits (one USDA key: 1,000 requests an hour, then
    // blocked for an hour; Open Food Facts: limits per server IP): a failed search is not retried,
    // and an answer is kept for the session, even one that lacks a provider that failed (staleTime
    // keeps it fresh; gcTime keeps it after the field stops showing it, instead of TanStack's
    // 5-minute default).
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  })
}

/**
 * Where a day page reads and writes meals: the signed-in account, through the NouriPilot API, or the
 * demo's in-memory store. Both speak the API's contract types, so pages and components never branch
 * on which one they have.
 */
export type MealSource = {
  /** Every meal query of this source starts with it: invalidate it after a write. */
  key: readonly string[]
  /** One local day: its meals and totals. */
  day: (date: string) => ReturnType<typeof dayOptions>
  create: (input: MealInput) => Promise<Meal>
  /** `input.version` is the version the edit started from; a stale one fails with a conflict. */
  replace: (mealId: string, input: MealReplace) => Promise<Meal>
  remove: (mealId: string) => Promise<void>
  /**
   * Suggestions for the meal form's Food field: the API's food search (USDA FoodData Central and
   * Open Food Facts), or the demo's saved foods.
   */
  foodSearch: (query: string) => ReturnType<typeof foodSearchOptions>
}

// The food search keys never start with a meal key, so a meal write never invalidates a search.
const accountSource: MealSource = {
  key: mealQueries.all(),
  day: (date) => dayOptions(mealQueries.all(), date, (signal) => readDay(date, signal)),
  create: createMeal,
  replace: replaceMeal,
  remove: deleteMeal,
  foodSearch: (query) => foodSearchOptions(['foods', 'search'], query, () => searchFoods(query)),
}

const demoKey = ['demo', 'meals'] as const

const demoSource: MealSource = {
  key: demoKey,
  day: (date) => dayOptions(demoKey, date, async () => demoStore().list(date)),
  create: async (input) => demoStore().create(input),
  replace: async (mealId, input) => demoStore().replace(mealId, input),
  remove: async (mealId) => demoStore().remove(mealId),
  foodSearch: (query) =>
    foodSearchOptions(['demo', 'foods'], query, async () => searchDemoFoods(query)),
}

export function mealSource(demo: boolean | undefined): MealSource {
  return demo ? demoSource : accountSource
}
