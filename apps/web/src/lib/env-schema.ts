import { z } from 'zod'

/** `.env` files leave unset keys as `KEY=`, so an empty string counts as missing. */
const unset = (value: unknown) => (value === '' ? undefined : value)
const httpUrl = () => z.url({ protocol: /^https?$/, error: 'Expected an http(s) URL' })

/**
 * Public web configuration. Shared by the runtime check (env.ts) and the build guard
 * (vite.config.ts), so a build rejects exactly the values the app would reject at runtime.
 * Vite inlines every VITE_* value into the public bundle, so none of these may be a secret.
 */
export const WebEnvSchema = z.object({
  /** Hono API origin. The trailing slash is dropped so request paths can be appended as-is. */
  VITE_API_URL: z.preprocess(
    unset,
    httpUrl().transform((url) => url.replace(/\/+$/, '')),
  ),
  // Reserved for the Supabase Auth screens; nothing reads them yet.
  VITE_SUPABASE_URL: z.preprocess(unset, httpUrl().optional()),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.preprocess(unset, z.string().optional()),
})
