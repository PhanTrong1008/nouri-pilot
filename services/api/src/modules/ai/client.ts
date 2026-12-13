/**
 * Typed client for the internal AI service (services/ai), built on openapi-fetch and the types that
 * `bun run contracts:generate` derives from contracts/ai.openapi.json.
 *
 * - Every call sends `Authorization: Bearer <serviceToken>` and forwards X-Request-Id, so both
 *   services log the same id. Nothing here logs the token or upstream bodies.
 * - Failures become AppErrors with public codes: a timeout is ai_service_timeout (504); a network
 *   error or upstream 5xx is ai_service_unavailable (503); upstream 401/403 (misconfigured service
 *   token), any other unexpected status, or an unreadable or missing body is ai_service_error (502).
 *   `cause` keeps the detail for server logs. A caller's abort is rethrown unchanged, so
 *   cancellation propagates.
 *
 * The generated types are compile-time only: responses are not validated at runtime here.
 * AI-derived values must be validated against application contracts (packages/contracts) before
 * they are persisted or delivered publicly.
 */
import createClient from 'openapi-fetch'
import { AppError } from '../../lib/errors'
import type { components, paths } from './openapi.gen'

export type AiServiceStatus = components['schemas']['ServiceStatus']

export interface AiClientOptions {
  baseUrl: string
  serviceToken: string
  /** Covers the whole call, including reading the response body. */
  timeoutMs: number
  /** Defaults to globalThis.fetch; tests inject a fake. */
  fetch?: (request: Request) => Promise<Response>
}

export interface AiCallOptions {
  /** Forwarded as X-Request-Id. */
  requestId?: string
  /** Caller cancellation, for example when the client of the public API disconnects. */
  signal?: AbortSignal
}

const UNAVAILABLE = 'The AI service is unavailable'
const UNEXPECTED = 'The AI service returned an unexpected response'

// shortcut: no retries, so one transient upstream failure fails the call. Add bounded retries with
// backoff for idempotent calls once a public endpoint depends on the AI service.
export function createAiClient({ baseUrl, serviceToken, timeoutMs, fetch }: AiClientOptions) {
  const client = createClient<paths>({
    baseUrl,
    fetch,
    headers: { Authorization: `Bearer ${serviceToken}` },
  })

  return {
    async getStatus({ requestId, signal }: AiCallOptions = {}): Promise<AiServiceStatus> {
      const { data, response } = await withTimeout(timeoutMs, signal, (combined) =>
        client.GET('/internal/v1/status', {
          headers: { 'X-Request-Id': requestId },
          signal: combined,
        }),
      )
      if (!response.ok) throw upstreamStatusError(response.status)
      if (data === undefined) {
        throw new AppError('ai_service_error', 502, UNEXPECTED, {
          cause: new Error(`AI service sent HTTP ${response.status} without a body`),
        })
      }
      return data
    },
  }
}

/**
 * Runs one call under a timeout combined with the caller's signal. openapi-fetch rejects only for
 * network failures, aborts and unparseable 2xx bodies (HTTP errors resolve), so a rejection is
 * classified by WHICH signal aborted: error names and messages differ between Bun, Node and browsers.
 */
async function withTimeout<T>(
  timeoutMs: number,
  callerSignal: AbortSignal | undefined,
  call: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const timeout = AbortSignal.timeout(timeoutMs)
  try {
    return await call(callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout)
  } catch (error) {
    if (callerSignal?.aborted) throw error
    if (timeout.aborted) {
      throw new AppError('ai_service_timeout', 504, 'The AI service did not respond in time', {
        cause: error,
      })
    }
    if (error instanceof TypeError) {
      throw new AppError('ai_service_unavailable', 503, UNAVAILABLE, { cause: error })
    }
    // For example a SyntaxError from a 2xx response whose body is not JSON.
    throw new AppError('ai_service_error', 502, UNEXPECTED, { cause: error })
  }
}

/** Only the status is kept: upstream bodies never reach errors or logs. */
function upstreamStatusError(status: number): AppError {
  if (status >= 500) {
    return new AppError('ai_service_unavailable', 503, UNAVAILABLE, {
      cause: new Error(`AI service responded with HTTP ${status}`),
    })
  }
  const detail =
    status === 401 || status === 403
      ? `AI service rejected the service token (HTTP ${status}); AI_SERVICE_TOKEN must be the same in services/api and services/ai`
      : `AI service responded with unexpected HTTP ${status}`
  return new AppError('ai_service_error', 502, UNEXPECTED, { cause: new Error(detail) })
}
