import { expect, inject, test } from 'vitest'
import { AppError } from '../src/lib/errors'
import { createAiClient } from '../src/modules/ai/client'

// Started by test/ai-service.ts: the real FastAPI service with a random per-run token.
const baseUrl = inject('aiServiceUrl')
const serviceToken = inject('aiServiceToken')

test('the service token gets the real status, and the request id round-trips', async () => {
  let echoedRequestId: string | null = null
  const client = createAiClient({
    baseUrl,
    serviceToken,
    timeoutMs: 5_000,
    // Real fetch, observed: the AI service echoes the forwarded X-Request-Id.
    fetch: async (request) => {
      const response = await fetch(request)
      echoedRequestId = response.headers.get('X-Request-Id')
      return response
    },
  })

  const status = await client.getStatus({ requestId: 'integration-request-1' })

  expect(status).toEqual({
    service: 'nouri-pilot-ai',
    version: expect.any(String),
    environment: 'test',
    llm_configured: expect.any(Boolean),
    tracing_enabled: expect.any(Boolean),
  })
  expect(echoedRequestId).toBe('integration-request-1')
})

test('a wrong service token maps the real 401 to ai_service_error', async () => {
  const client = createAiClient({
    baseUrl,
    serviceToken: `${serviceToken}-wrong`,
    timeoutMs: 5_000,
  })

  const error = await client.getStatus().catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(AppError)
  expect(error).toMatchObject({ code: 'ai_service_error', status: 502 })
})
