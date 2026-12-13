import { LocalDateSchema } from '@nouri-pilot/contracts'
import { z } from 'zod'

/**
 * Search params of the day pages (/overview and /meals). An invalid or out-of-range ?date= falls back
 * to today instead of failing the page. ?demo=true shows the demo's sample data instead of the
 * signed-in account's, so the pages can be explored without an account.
 */
export const DaySearchSchema = z.object({
  date: LocalDateSchema.optional().catch(undefined),
  demo: z.literal(true).optional().catch(undefined),
})
