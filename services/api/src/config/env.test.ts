import { expect, test } from 'vitest'
import { loadConfig } from './env'

// Fixture environment with test-only values.
const validEnv = {
  WEB_URL: 'http://localhost:3000',
  AI_SERVICE_URL: 'http://127.0.0.1:8000',
  AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
}

test('a valid environment parses into camelCased config with defaults', () => {
  expect(
    loadConfig({ ...validEnv, DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/db' }),
  ).toEqual({
    nodeEnv: 'development',
    port: 4000,
    webUrl: 'http://localhost:3000',
    aiServiceUrl: 'http://127.0.0.1:8000',
    aiServiceToken: validEnv.AI_SERVICE_TOKEN,
    aiServiceTimeoutMs: 10_000,
    databaseUrl: 'postgresql://postgres:postgres@127.0.0.1:54322/db',
    supabaseUrl: undefined,
    usdaApiKey: undefined,
    openFoodFactsBaseUrl: undefined,
  })
})

test('WEB_URL is reduced to the origin that browsers send', () => {
  expect(loadConfig({ ...validEnv, WEB_URL: 'http://localhost:3000/' }).webUrl).toBe(
    'http://localhost:3000',
  )
})

test.each([
  ['missing', undefined],
  ['too short', 'short-secret-value'],
])('a %s AI_SERVICE_TOKEN is rejected by name, never by value', (_case, token) => {
  const error = captureError(() => loadConfig({ ...validEnv, AI_SERVICE_TOKEN: token }))

  expect(error.message).toContain('AI_SERVICE_TOKEN: must be at least 32 characters')
  expect(error.message).toContain('just setup')
  expect(error.message).not.toContain('short-secret-value')
})

test('a comma-separated AI_SERVICE_TOKEN pair is rejected: the API sends exactly one token', () => {
  const pair = 'old-secret-token-0123456789abcdef,new-secret-token-0123456789abcdef'

  const error = captureError(() => loadConfig({ ...validEnv, AI_SERVICE_TOKEN: pair }))

  expect(error.message).toContain('AI_SERVICE_TOKEN: must be one token without commas')
  expect(error.message).not.toContain('secret-token')
})

test('empty values count as unset', () => {
  const config = loadConfig({ ...validEnv, PORT: '', USDA_API_KEY: '', DATABASE_URL: '' })
  expect(config.port).toBe(4000)
  expect(config.usdaApiKey).toBeUndefined()
  expect(config.databaseUrl).toBeUndefined()

  expect(() => loadConfig({ ...validEnv, AI_SERVICE_TOKEN: '' })).toThrow(/AI_SERVICE_TOKEN/)
})

test('optional integration settings are format-checked when present', () => {
  const error = captureError(() =>
    loadConfig({ ...validEnv, DATABASE_URL: 'mysql://user:hunter2@db/app' }),
  )

  expect(error.message).toContain('DATABASE_URL: must be a postgres:// or postgresql:// URL')
  expect(error.message).not.toContain('hunter2')
})

function captureError(run: () => unknown): Error {
  try {
    run()
  } catch (error) {
    if (error instanceof Error) return error
  }
  throw new Error('expected an Error to be thrown')
}
