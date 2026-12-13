import { z } from 'zod'
import { WebEnvSchema } from '@/lib/env-schema'

const parsed = WebEnvSchema.safeParse(import.meta.env)
if (!parsed.success) {
  throw new Error(
    `Invalid web environment (see apps/web/.env.example):\n${z.prettifyError(parsed.error)}`,
  )
}

export const env = parsed.data
