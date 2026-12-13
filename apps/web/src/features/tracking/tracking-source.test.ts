import { partialMatchKey, type QueryKey } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { DEMO_GOALS } from '@/features/demo/demo-fixtures'
import { demoStore } from '@/features/demo/demo-store'
import { mealSource } from '@/features/meals/meal-source'
import { trackingSource } from '@/features/tracking/tracking-source'
import { createQueryClient } from '@/lib/query-client'

// The account's requests are not called here: that would need a network mock. The API route tests
// cover goals and check-ins on the server.

describe('the demo source', () => {
  it('reads the goals and check-ins from the demo store', async () => {
    // Not the sample's goals, so only the store can answer them.
    const goals = demoStore().saveGoals({ ...DEMO_GOALS, proteinG: 150 })
    const client = createQueryClient()
    const source = trackingSource(true)

    await expect(client.fetchQuery(source.goals)).resolves.toEqual(goals)
    await expect(client.fetchQuery(source.measurements)).resolves.toEqual(
      demoStore().measurements(),
    )
  })

  it('writes to the demo store, and rejects like the API', async () => {
    const source = trackingSource(true)
    const goals = { ...DEMO_GOALS, energyKcal: 1800, fatG: null }
    // Long before the sample, so the check-in is new.
    const date = '2020-06-15'
    const values = {
      weightKg: 72.5,
      heightCm: null,
      bodyFatPercent: null,
      bustCm: null,
      waistCm: 81,
      hipsCm: null,
    }

    await source.saveGoals(goals)
    expect(demoStore().goals()).toEqual(goals)

    await source.saveMeasurement(date, values)
    expect(demoStore().measurements().measurements).toContainEqual({ date, ...values })

    await source.removeMeasurement(date)
    await expect(source.removeMeasurement(date)).rejects.toMatchObject({
      name: 'ApiRequestError',
      code: 'not_found',
      status: 404,
    })
  })
})

describe('query keys', () => {
  /** The account's goals and check-ins, then the demo's. */
  const keys: QueryKey[] = [false, true].flatMap((demo) => {
    const { goals, measurements } = trackingSource(demo)
    return [goals.queryKey, measurements.queryKey]
  })

  /** The keys among `keys` that invalidating `prefix` refetches, matched as TanStack Query does. */
  const refetchedBy = (prefix: QueryKey) => keys.filter((key) => partialMatchKey(key, prefix))

  // A write invalidates its own query's key: it must never refetch the other store's data.
  it('gives each query its own key, apart from the other store', () => {
    for (const key of keys) expect(refetchedBy(key)).toEqual([key])
  })

  it.each([false, true])('never starts with a meal key (demo: %s)', (demo) => {
    expect(refetchedBy(mealSource(demo).key)).toEqual([])
  })
})
