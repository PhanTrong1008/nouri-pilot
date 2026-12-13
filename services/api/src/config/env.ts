import { z } from 'zod'

const httpUrl = (example: string) =>
  z.url({ protocol: /^https?$/, error: `must be an http(s) URL, for example ${example}` })

const tokenMessage =
  'must be at least 32 characters: run `just setup` to generate the token shared with services/ai'

export const EnvSchema = z
  .object({
    // Core settings: the API refuses to start without them.
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    WEB_URL: httpUrl('http://localhost:3000'),
    AI_SERVICE_URL: httpUrl('http://127.0.0.1:8000'),
    // services/ai accepts two comma-separated tokens while rotating; the API sends exactly one.
    AI_SERVICE_TOKEN: z
      .string({ error: tokenMessage })
      .min(32, { error: tokenMessage })
      .refine((token) => !token.includes(','), {
        error: 'must be one token without commas (only services/ai takes two, during rotation)',
      }),
    AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(10_000),

    // Integration settings: optional until the feature that uses them ships, never malformed.
    DATABASE_URL: z
      .url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// or postgresql:// URL' })
      .optional(),
    // Future auth verifies Supabase JWTs against the issuer `${SUPABASE_URL}/auth/v1`.
    SUPABASE_URL: httpUrl('http://127.0.0.1:54321').optional(),
    USDA_API_KEY: z.string().optional(),
    OPEN_FOOD_FACTS_BASE_URL: httpUrl('https://world.openfoodfacts.org').optional(),
  })
  .transform((env) => ({
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    // Browsers send Origin without a path or trailing slash, and CORS compares it exactly.
    webUrl: new URL(env.WEB_URL).origin,
    aiServiceUrl: env.AI_SERVICE_URL,
    aiServiceToken: env.AI_SERVICE_TOKEN,
    aiServiceTimeoutMs: env.AI_SERVICE_TIMEOUT_MS,
    databaseUrl: env.DATABASE_URL,
    supabaseUrl: env.SUPABASE_URL,
    usdaApiKey: env.USDA_API_KEY,
    openFoodFactsBaseUrl: env.OPEN_FOOD_FACTS_BASE_URL,
  }))

export type AppConfig = z.output<typeof EnvSchema>

/**
 * Validates the environment once at startup. Empty values count as unset, so `KEY=` in .env falls
 * back to the default (or fails when the key is required).
 *
 * Throws an Error listing each invalid variable NAME with its issue. Values never appear in it:
 * Zod leaves inputs out of issue messages, so secrets cannot leak into logs.
 */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const defined = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''))
  const result = EnvSchema.safeParse(defined)
  if (result.success) return result.data

  const lines = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
  throw new Error(`Invalid API configuration (see services/api/.env.example):\n${lines.join('\n')}`)
}
