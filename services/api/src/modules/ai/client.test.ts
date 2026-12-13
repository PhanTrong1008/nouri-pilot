import { expect, test, vi } from 'vitest'
import { AppError } from '../../lib/errors'
import { type AiServiceStatus, createAiClient } from './client'

// Fixtures: an injected fetch replaces the network in every test.
const serviceToken = 'fixture-service-token-0123456789abcdef'
const status: AiServiceStatus = {
  service: 'nouri-pilot-ai',
  version: '0.1.0',
  environment: 'test',
  llm_configured: false,
  tracing_enabled: false,
}

function clientWith(fetch: (request: Request) => Promise<Response>, timeoutMs = 1_000) {
  return createAiClient({ baseUrl: 'http://ai.test', serviceToken, timeoutMs, fetch })
}

// Held the way a real network stack holds in-flight requests. Node's Request forwards aborts
// through a WeakRef, so an unreferenced fake request can be garbage-collected and never abort.
const inFlight = new Set<Request>()

/** A fetch that never answers and, like a real one, rejects with the abort reason. */
function neverResponds(request: Request): Promise<Response> {
  return new Promise((_resolve, reject) => {
    request.signal.throwIfAborted()
    inFlight.add(request)
    request.signal.addEventListener(
      'abort',
      () => {
        inFlight.delete(request)
        reject(request.signal.reason)
      },
      { once: true },
    )
  })
}

test('getStatus returns the typed status, sends the bearer token and forwards the request id', async () => {
  const fetch = vi.fn(async (_request: Request) => Response.json(status))

  await expect(clientWith(fetch).getStatus({ requestId: 'req-123' })).resolves.toEqual(status)

  const request = fetch.mock.calls[0]?.[0]
  expect(request?.url).toBe('http://ai.test/internal/v1/status')
  expect(request?.headers.get('Authorization')).toBe(`Bearer ${serviceToken}`)
  expect(request?.headers.get('X-Request-Id')).toBe('req-123')
})

test('a slow AI service gives ai_service_timeout', async () => {
  await expect(clientWith(neverResponds, 20).getStatus()).rejects.toMatchObject({
    code: 'ai_service_timeout',
    status: 504,
  })
})

test('a network error gives ai_service_unavailable', async () => {
  const refused = async (): Promise<Response> => {
    throw new TypeError('fetch failed')
  }

  await expect(clientWith(refused).getStatus()).rejects.toMatchObject({
    code: 'ai_service_unavailable',
    status: 503,
  })
})

// [upstream response, expected code, expected status, upstream status, upstream body]
test.each([
  ['401 (wrong service token)', 'ai_service_error', 502, 401, '{"error":{"code":"unauthorized"}}'],
  ['500', 'ai_service_unavailable', 503, 500, 'Internal Server Error'],
  ['200 that is not JSON', 'ai_service_error', 502, 200, '<html>'],
  ['200 without a body', 'ai_service_error', 502, 200, null],
] as const)('an upstream %s gives %s', async (_case, code, status, upstreamStatus, body) => {
  const error = await clientWith(async () => new Response(body, { status: upstreamStatus }))
    .getStatus()
    .catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(AppError)
  expect(error).toMatchObject({ code, status })
})

test('a caller abort is rethrown unchanged', async () => {
  const controller = new AbortController()
  const reason = new Error('the public API client disconnected')

  const pending = clientWith(neverResponds).getStatus({ signal: controller.signal })
  controller.abort(reason)

  await expect(pending).rejects.toBe(reason)
})
