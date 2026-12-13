import { z } from 'zod'

/** Process liveness of the Hono API. It does not check the database, the AI service, or providers. */
export const HealthResponseSchema = z
  .object({
    status: z.literal('ok'),
    service: z.literal('nouri-pilot-api'),
  })
  .meta({ id: 'HealthResponse' })

export type HealthResponse = z.infer<typeof HealthResponseSchema>
