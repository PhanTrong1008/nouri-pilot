import { HealthResponseSchema } from '@nouri-pilot/contracts'
import { queryOptions } from '@tanstack/react-query'
import { apiGet } from '@/lib/api-client'

/** Query keys and options for the API status, so every caller shares one cache entry. */
export const statusQueries = {
  all: () => ['status'] as const,
  health: () =>
    queryOptions({
      queryKey: [...statusQueries.all(), 'health'],
      queryFn: ({ signal }) => apiGet('/api/v1/health', HealthResponseSchema, signal),
      // A status check should report a failure at once; the Retry button is the retry.
      retry: false,
    }),
}
