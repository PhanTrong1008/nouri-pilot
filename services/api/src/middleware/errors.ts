import type { Hook } from '@hono/zod-openapi'
import type { ApiErrorCode } from '@nouri-pilot/contracts'
import type { Context, ErrorHandler, NotFoundHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AppEnv } from '../lib/app-env'
import { AppError, apiError } from '../lib/errors'
import type { Logger } from '../lib/logger'

/**
 * Renders every thrown error as the ApiError envelope. Server errors are logged as `request_failed`
 * with the request id (stack and cause included); responses never carry stacks, causes or internal
 * messages.
 */
export function errorHandler(logger: Logger): ErrorHandler<AppEnv> {
  return (err, c) => {
    const requestId = c.get('requestId')

    if (err instanceof AppError) {
      if (err.status >= 500) {
        logger.error('request_failed', { requestId, code: err.code, error: err })
      }
      return c.json(apiError(err.code, err.message, requestId), err.status)
    }

    if (err instanceof HTTPException) {
      const serverError = err.status >= 500
      if (serverError) logger.error('request_failed', { requestId, error: err })
      const code: ApiErrorCode =
        err.status === 404 ? 'not_found' : serverError ? 'internal_error' : 'bad_request'
      // 4xx messages are written for clients (e.g. "Malformed JSON in request body"); 5xx may be internal.
      const message = serverError ? 'Internal server error' : err.message || 'Request failed'
      const response = c.json(apiError(code, message, requestId), err.status)
      // Keep headers that middleware attached to err.res, such as WWW-Authenticate on a 401.
      err.res?.headers.forEach((value, name) => {
        if (name !== 'content-type' && name !== 'content-length') response.headers.set(name, value)
      })
      return response
    }

    logger.error('request_failed', { requestId, error: err })
    return c.json(apiError('internal_error', 'Internal server error', requestId), 500)
  }
}

export const notFound: NotFoundHandler<AppEnv> = (c) =>
  c.json(apiError('not_found', 'Route not found', c.get('requestId')), 404)

/** bodyLimit's onError: the request body is over the limit, so no route runs. */
export const payloadTooLarge = (c: Context<AppEnv>) =>
  c.json(apiError('payload_too_large', 'Request body is too large', c.get('requestId')), 413)

/** zod-openapi defaultHook: a short 400 that names the invalid request part, never its values. */
export const validationHook: Hook<unknown, AppEnv, string, Response | undefined> = (result, c) => {
  if (!result.success) {
    return c.json(
      apiError('validation_failed', `Invalid request ${result.target}`, c.get('requestId')),
      400,
    )
  }
}
