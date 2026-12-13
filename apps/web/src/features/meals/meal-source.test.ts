import type { FoodSearchResponse } from '@nouri-pilot/contracts'
import { QueryObserver } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { searchFoods } from '@/features/foods/foods.queries'
import { mealSource } from '@/features/meals/meal-source'
import { ApiRequestError } from '@/lib/api-client'
import { createQueryClient } from '@/lib/query-client'

// One USDA key serves every user, so these options are the web's share of protecting its quota.
vi.mock('@/features/foods/foods.queries', () => ({ searchFoods: vi.fn() }))

beforeEach(() => {
  vi.mocked(searchFoods).mockReset()
})

describe('foodSearch', () => {
  it.each([false, true])('keeps an answer for the session (demo: %s)', (demo) => {
    expect(mealSource(demo).foodSearch('apple')).toMatchObject({
      staleTime: Number.POSITIVE_INFINITY,
      gcTime: Number.POSITIVE_INFINITY,
    })
  })

  it('keys case and spacing variants of a text together', () => {
    const { foodSearch } = mealSource(false)

    expect(foodSearch('Chicken  Breast').queryKey).toEqual(foodSearch('chicken breast').queryKey)
  })

  it('sends a failed search once, as typed, although the app default retries a 503', async () => {
    vi.mocked(searchFoods).mockRejectedValue(
      new ApiRequestError({
        code: 'food_provider_unavailable',
        message: 'Unavailable.',
        status: 503,
      }),
    )

    await expect(
      createQueryClient().fetchQuery(mealSource(false).foodSearch('Chicken  Breast')),
    ).rejects.toBeInstanceOf(ApiRequestError)
    expect(searchFoods).toHaveBeenCalledExactlyOnceWith('Chicken  Breast')
  })

  it('keeps the answer to a search the field has moved on from', async () => {
    const client = createQueryClient()
    const answer: FoodSearchResponse = { configured: true, foods: [] }
    let respond: (response: FoodSearchResponse) => void = () => {}
    vi.mocked(searchFoods).mockReturnValue(
      new Promise((resolve) => {
        respond = resolve
      }),
    )
    const options = mealSource(false).foodSearch('apple')

    // The field's only observer leaves for newer text before the answer arrives.
    const leave = new QueryObserver(client, options).subscribe(() => {})
    leave()
    respond(answer)

    await vi.waitFor(() => expect(client.getQueryData(options.queryKey)).toEqual(answer))
  })
})
