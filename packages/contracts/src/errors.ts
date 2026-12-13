import { z } from 'zod'

/** Stable, machine-readable error codes returned by the public API. Messages may change; codes may not. */
export const ApiErrorCodeSchema = z.enum([
  'bad_request',
  'validation_failed',
  'not_found',
  'payload_too_large',
  'internal_error',
  'ai_service_unavailable',
  'ai_service_timeout',
  'ai_service_error',
])
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>

/** Error envelope for every non-2xx API response. `requestId` matches the X-Request-Id header. */
export const ApiErrorSchema = z
  .object({
    error: z.object({
      code: ApiErrorCodeSchema,
      message: z.string(),
      requestId: z.string(),
    }),
  })
  .meta({ id: 'ApiError' })

export type ApiError = z.infer<typeof ApiErrorSchema>
