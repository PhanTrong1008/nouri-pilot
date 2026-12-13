import { HealthResponseSchema } from '@nouri-pilot/contracts'
import { describe, expect, it, vi } from 'vitest'
import { ApiRequestError, apiGet } from '@/lib/api-client'

// Mock: fetch is stubbed for the whole file, so no test touches the network. VITE_API_URL is the
// fixture origin http://api.test, set by `test.env` in vite.config.ts.
const fetchMock = vi.fn<typeof fetch>()
vi.stubGlobal('fetch', fetchMock)

const health = () => apiGet('/api/v1/health', HealthResponseSchema)

describe('apiGet', () => {
  it('returns the schema-validated body', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ status: 'ok', service: 'nouri-pilot-api' }))

    await expect(health()).resolves.toEqual({ status: 'ok', service: 'nouri-pilot-api' })
    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/v1/health', {
      headers: { Accept: 'application/json' },
      signal: undefined,
    })
  })

  it('keeps the code and request id of an API error envelope', async () => {
    const envelope = {
      error: { code: 'internal_error', message: 'Something went wrong.', requestId: 'req-123' },
    }
    fetchMock.mockResolvedValueOnce(Response.json(envelope, { status: 500 }))

    const error = await health().catch((thrown: unknown) => thrown)

    expect(error).toBeInstanceOf(ApiRequestError)
    expect(error).toMatchObject({
      code: 'internal_error',
      message: 'Something went wrong.',
      status: 500,
      requestId: 'req-123',
    })
  })

  it('reports a rejected fetch as network_error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    await expect(health()).rejects.toMatchObject({ code: 'network_error', status: 0 })
  })

  it.each([
    [
      'a body that fails the schema',
      Response.json({ status: 'degraded' }, { headers: { 'X-Request-Id': 'req-456' } }),
      { status: 200, requestId: 'req-456' },
    ],
    [
      'a non-JSON error page',
      new Response('<h1>Bad gateway</h1>', { status: 502 }),
      { status: 502, requestId: undefined },
    ],
  ])('reports %s as invalid_response', async (_case, response, expected) => {
    fetchMock.mockResolvedValueOnce(response)

    await expect(health()).rejects.toMatchObject({ code: 'invalid_response', ...expected })
  })

  it('rethrows a caller abort unchanged', async () => {
    const controller = new AbortController()
    controller.abort()
    fetchMock.mockRejectedValueOnce(controller.signal.reason)

    await expect(apiGet('/api/v1/health', HealthResponseSchema, controller.signal)).rejects.toBe(
      controller.signal.reason,
    )
  })
})
