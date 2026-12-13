import { createRoute } from '@hono/zod-openapi'
import { ApiErrorSchema } from '@nouri-pilot/contracts'
import { HTTPException } from 'hono/http-exception'
import { expect, test, vi } from 'vitest'
import { z } from 'zod'
import { createApp } from '../app'
import { loadConfig } from '../config/env'
import { AppError } from '../lib/errors'

const config = loadConfig({
  NODE_ENV: 'test',
  WEB_URL: 'http://localhost:3000',
  AI_SERVICE_URL: 'http://127.0.0.1:8000',
  AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
  SUPABASE_URL: 'http://127.0.0.1:54321',
})

const fakeLogger = () => ({ info: vi.fn(), error: vi.fn() })

/** Fixture: the real app and middleware chain plus one route that throws `error`. */
async function requestThrowing(error: unknown) {
  const logger = fakeLogger()
  const app = createApp({ config, logger })
  app.get('/fixture', () => {
    throw error
  })
  const res = await app.request('/fixture')
  const text = await res.text()
  return { res, text, body: ApiErrorSchema.parse(JSON.parse(text)).error, logger }
}

test('an AppError renders its code, status and public message, never its cause', async () => {
  const cause = new Error('upstream detail')

  const { res, text, body, logger } = await requestThrowing(
    new AppError('ai_service_timeout', 504, 'The AI service did not respond in time', { cause }),
  )

  expect(res.status).toBe(504)
  expect(body).toEqual({
    code: 'ai_service_timeout',
    message: 'The AI service did not respond in time',
    requestId: res.headers.get('X-Request-Id'),
  })
  expect(text).not.toContain('upstream detail')
  expect(logger.error).toHaveBeenCalledWith('request_failed', {
    requestId: body.requestId,
    code: 'ai_service_timeout',
    error: expect.any(AppError),
  })
})

test.each([
  [404, 'not_found'],
  [415, 'bad_request'],
  [503, 'internal_error'],
] as const)('HTTPException %i maps to %s', async (status, code) => {
  const { res, body, logger } = await requestThrowing(
    new HTTPException(status, { message: 'Not here' }),
  )

  expect(res.status).toBe(status)
  expect(body.code).toBe(code)
  expect(body.message).toBe(status >= 500 ? 'Internal server error' : 'Not here')
  // Only server errors are logged as failures.
  const failures = logger.error.mock.calls.filter(([event]) => event === 'request_failed')
  expect(failures).toHaveLength(status >= 500 ? 1 : 0)
})

test('an HTTPException keeps the headers of its response, such as WWW-Authenticate', async () => {
  const challenge = new Response(null, { headers: { 'WWW-Authenticate': 'Bearer' } })

  const { res, body } = await requestThrowing(new HTTPException(401, { res: challenge }))

  expect(res.status).toBe(401)
  expect(res.headers.get('WWW-Authenticate')).toBe('Bearer')
  expect(res.headers.get('Content-Type')).toContain('application/json')
  expect(body).toMatchObject({ code: 'bad_request', message: 'Request failed' })
})

test('an unknown error is a generic 500, logged server-side with the request id', async () => {
  const error = new Error('connect to postgres://app:hunter2@db failed')

  const { res, text, body, logger } = await requestThrowing(error)

  expect(res.status).toBe(500)
  // Exactly the envelope: no stack, cause or original message.
  expect(JSON.parse(text)).toEqual({
    error: { code: 'internal_error', message: 'Internal server error', requestId: body.requestId },
  })
  expect(text).not.toContain('hunter2')
  expect(logger.error).toHaveBeenCalledWith('request_failed', { requestId: body.requestId, error })
})

test('invalid input is a 400 validation_failed that never echoes the value', async () => {
  // Fixture route: no production route validates input yet.
  const route = createRoute({
    method: 'get',
    path: '/fixture/validated',
    request: { query: z.object({ limit: z.coerce.number().int().max(10) }) },
    responses: {
      200: {
        description: 'OK',
        content: { 'application/json': { schema: z.object({ limit: z.number() }) } },
      },
    },
  })
  const app = createApp({ config, logger: fakeLogger() })
  app.openapi(route, (c) => c.json({ limit: c.req.valid('query').limit }, 200))

  const res = await app.request('/fixture/validated?limit=secret-input')
  const text = await res.text()

  expect(res.status).toBe(400)
  expect(ApiErrorSchema.parse(JSON.parse(text)).error).toEqual({
    code: 'validation_failed',
    message: 'Invalid request query',
    requestId: res.headers.get('X-Request-Id'),
  })
  expect(text).not.toContain('secret-input')
})
