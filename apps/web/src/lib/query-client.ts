import { QueryClient } from '@tanstack/react-query'
import { ApiRequestError } from '@/lib/api-client'

/**
 * Retries a query once when the failure may be transient: no response, a 5xx, 408 or 429. Any other
 * 4xx would fail the same way again. Anything that is not an ApiRequestError is a caller abort
 * (apiGet rethrows those unchanged, whatever the abort reason) or a bug, so it never retries.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount > 0 || !(error instanceof ApiRequestError)) return false
  const { status } = error
  return status < 400 || status >= 500 || status === 408 || status === 429
}

/** The app's one cache, created in main.tsx and shared with the router context (for loaders). */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // Mutations keep the library default of no retries: a repeated write is not always safe.
      queries: { staleTime: 30_000, retry: shouldRetryQuery },
    },
  })
}
