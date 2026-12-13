import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { expect, test } from 'vitest'
import { EnvSchema, loadConfig } from './env'

// The committed example that `just setup` copies to services/api/.env.
const example = parseEnv(readFileSync(new URL('../../.env.example', import.meta.url), 'utf8'))

test('.env.example and EnvSchema list the same variables', () => {
  const schemaKeys = Object.keys(EnvSchema.in.shape).sort()
  expect(schemaKeys.length).toBeGreaterThan(0)

  expect(Object.keys(example).sort()).toEqual(schemaKeys)
})

test('.env.example loads once its AI_SERVICE_TOKEN is filled in', () => {
  // Blank by design: `just setup` generates the token, and a real one must never be committed.
  expect(example.AI_SERVICE_TOKEN).toBe('')

  // 43 characters: the length `just setup` generates (32 random bytes, base64url).
  expect(() => loadConfig({ ...example, AI_SERVICE_TOKEN: 'x'.repeat(43) })).not.toThrow()
})
