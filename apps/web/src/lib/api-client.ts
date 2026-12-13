import { type ApiErrorCode, ApiErrorSchema } from '@nouri-pilot/contracts'
import type { z } from 'zod'
import { env } from '@/lib/env'

/** Codes from the API's error envelope, plus two that only the client can detect. */
export type ApiRequestErrorCode = ApiErrorCode | 'network_error' | 'invalid_response'

type ApiRequestErrorInit = {
  code: ApiRequestErrorCode
  message: string
  status: number
  requestId?: string | undefined
}

/** The one error type API calls reject with, apart from caller aborts. */
export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError'
  readonly code: ApiRequestErrorCode
  /** HTTP status, or 0 when no response arrived (the convention of `Response.error()`). */
  readonly status: number
  readonly requestId: string | undefined

  constructor({ code, message, status, requestId }: ApiRequestErrorInit) {
    super(message)
    this.code = code
    this.status = status
    this.requestId = requestId
  }
}

/**
 * GETs `path` from the NouriPilot API and returns the body validated by `schema`.
 *
 * A caller abort (TanStack Query cancelling a stale request) is rethrown unchanged so the query
 * library recognises the cancellation; every other failure becomes an ApiRequestError.
 */
export async function apiGet<T>(
  path: `/${string}`,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response
  let text: string
  try {
    response = await fetch(`${env.VITE_API_URL}${path}`, {
      headers: { Accept: 'application/json' },
      signal,
    })
    text = await response.text()
  } catch (error) {
    // Classify by the signal, not the error: abort errors differ across browsers and runtimes.
    if (signal?.aborted) throw error
    throw new ApiRequestError({
      code: 'network_error',
      message: `Could not reach the API at ${env.VITE_API_URL}.`,
      status: 0,
    })
  }

  const body = parseJson(text)

  if (!response.ok) {
    const envelope = ApiErrorSchema.safeParse(body)
    if (!envelope.success) throw invalidResponse(response)
    const { code, message, requestId } = envelope.data.error
    throw new ApiRequestError({ code, message, status: response.status, requestId })
  }

  const result = schema.safeParse(body)
  if (!result.success) throw invalidResponse(response)
  return result.data
}

/** Returns undefined for an empty or non-JSON body; schema validation decides if that is valid. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function invalidResponse(response: Response): ApiRequestError {
  return new ApiRequestError({
    code: 'invalid_response',
    message: `The API answered HTTP ${response.status} with an unexpected body.`,
    status: response.status,
    // Readable only when the API lists X-Request-Id in Access-Control-Expose-Headers.
    requestId: response.headers.get('X-Request-Id') ?? undefined,
  })
}
