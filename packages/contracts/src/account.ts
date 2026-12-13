import { z } from 'zod'

/** The signed-in user, as identified by their verified Supabase access token. */
export const MeResponseSchema = z
  .object({
    /** The Supabase Auth user ID (`auth.users.id`). */
    id: z.uuid(),
    /** Null for accounts without an email address, such as phone sign-ins. */
    email: z.string().nullable(),
  })
  .meta({ id: 'MeResponse' })

export type MeResponse = z.infer<typeof MeResponseSchema>
