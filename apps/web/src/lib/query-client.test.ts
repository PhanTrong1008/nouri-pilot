import { describe, expect, it } from 'vitest'
import { ApiRequestError } from '@/lib/api-client'
import { shouldRetryQuery } from '@/lib/query-client'

// The predicate reads only the status, so one code serves every case.
const failure = (status: number) =>
  new ApiRequestError({ code: 'internal_error', message: 'Request failed.', status })

describe('shouldRetryQuery', () => {
  it.each([0, 408, 429, 500, 503])('retries status %i once', (status) => {
    expect(shouldRetryQuery(0, failure(status))).toBe(true)
    expect(shouldRetryQuery(1, failure(status))).toBe(false)
  })

  it.each([400, 401, 403, 404, 413, 422])('never retries status %i', (status) => {
    expect(shouldRetryQuery(0, failure(status))).toBe(false)
  })

  it('never retries a caller abort', () => {
    const controller = new AbortController()
    controller.abort()

    expect(shouldRetryQuery(0, controller.signal.reason)).toBe(false)
  })
})
