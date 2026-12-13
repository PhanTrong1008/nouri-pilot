import type { ApiError, ApiErrorCode } from '@nouri-pilot/contracts'
import type { ClientErrorStatusCode, ServerErrorStatusCode } from 'hono/utils/http-status'

type ErrorStatus = ClientErrorStatusCode | ServerErrorStatusCode

/**
 * An expected failure with a stable public code. Throw it anywhere; errorHandler
 * (middleware/errors.ts) renders it as the ApiError envelope. `message` is sent to clients, so
 * internal detail belongs in `cause`, which only reaches server logs.
 */
export class AppError extends Error {
  readonly code: ApiErrorCode
  readonly status: ErrorStatus

  constructor(code: ApiErrorCode, status: ErrorStatus, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'AppError'
    this.code = code
    this.status = status
  }
}

/** The public error envelope. `requestId` must equal the X-Request-Id response header. */
export function apiError(code: ApiErrorCode, message: string, requestId: string): ApiError {
  return { error: { code, message, requestId } }
}
