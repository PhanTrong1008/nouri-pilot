import { MeResponseSchema } from '@nouri-pilot/contracts'
import { queryOptions } from '@tanstack/react-query'
import { apiGet } from '@/lib/api-client'

/** Query keys and options for the signed-in user's account. */
export const accountQueries = {
  all: () => ['account'] as const,
  me: () =>
    queryOptions({
      queryKey: [...accountQueries.all(), 'me'],
      queryFn: ({ signal }) => apiGet('/api/v1/me', MeResponseSchema, signal),
    }),
}
