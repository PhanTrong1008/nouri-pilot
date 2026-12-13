import { HealthResponseSchema } from '@nouri-pilot/contracts'
import type { Session } from '@supabase/auth-js'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { ApiRequestError, apiGet, apiSend } from '@/lib/api-client'
import { getSession } from '@/lib/auth'

// Mock: fetch is stubbed for the whole file, so no test touches the network. VITE_API_URL is the
// fixture origin http://api.test, set by `test.env` in vite.config.ts.
const fetchMock = vi.fn<typeof fetch>()
vi.stubGlobal('fetch', fetchMock)

// Mock: signed out unless a test signs someone in.
vi.mock('@/lib/auth', () => ({ getSession: vi.fn(async () => null) }))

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

  it('sends the access token of the signed-in user', async () => {
    vi.mocked(getSession).mockResolvedValueOnce({ access_token: 'fixture-access-token' } as Session)
    fetchMock.mockResolvedValueOnce(Response.json({ status: 'ok', service: 'nouri-pilot-api' }))

    await health()

    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/v1/health', {
      headers: { Accept: 'application/json', Authorization: 'Bearer fixture-access-token' },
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

describe('apiSend', () => {
  // Any schema serves: apiSend only hands the response to it.
  const created = z.object({ id: z.string() })
  const input = { description: 'Rice' }

  it('sends the body as JSON with the access token and returns the validated body', async () => {
    vi.mocked(getSession).mockResolvedValueOnce({ access_token: 'fixture-access-token' } as Session)
    fetchMock.mockResolvedValueOnce(Response.json({ id: 'meal-1' }, { status: 201 }))

    await expect(apiSend('POST', '/api/v1/meals', created, input)).resolves.toEqual({
      id: 'meal-1',
    })
    expect(fetchMock).toHaveBeenLastCalledWith('http://api.test/api/v1/meals', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'Bearer fixture-access-token',
      },
      body: JSON.stringify(input),
      signal: undefined,
    })
  })

  it('resolves a 204 as undefined and sends no body for DELETE', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(apiSend('DELETE', '/api/v1/meals/meal-1', z.undefined())).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenLastCalledWith('http://api.test/api/v1/meals/meal-1', {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
      signal: undefined,
    })
  })

  it('keeps the conflict code of a 409 envelope', async () => {
    const envelope = {
      error: { code: 'conflict', message: 'This meal has changed.', requestId: 'req-789' },
    }
    fetchMock.mockResolvedValueOnce(Response.json(envelope, { status: 409 }))

    const error = await apiSend('PUT', '/api/v1/meals/meal-1', created, input).catch(
      (thrown: unknown) => thrown,
    )

    expect(error).toBeInstanceOf(ApiRequestError)
    expect(error).toMatchObject({ code: 'conflict', status: 409, requestId: 'req-789' })
  })
})
