import { expect, test } from 'vitest'
import { loadConfig } from './env'

// Fixture environment with test-only values.
const validEnv = {
  WEB_URL: 'http://localhost:3000',
  AI_SERVICE_URL: 'http://127.0.0.1:8000',
  AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
  SUPABASE_URL: 'http://127.0.0.1:54321',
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
    supabaseUrl: 'http://127.0.0.1:54321',
    usdaApiKey: undefined,
    openFoodFactsContact: undefined,
    openFoodFactsBaseUrl: undefined,
  })
})

test('WEB_URL is reduced to the origin that browsers send', () => {
  expect(loadConfig({ ...validEnv, WEB_URL: 'http://localhost:3000/' }).webUrl).toBe(
    'http://localhost:3000',
  )
})

test('SUPABASE_URL is required and loses a trailing slash, because the issuer is built from it', () => {
  expect(loadConfig({ ...validEnv, SUPABASE_URL: 'https://abc.supabase.co/' }).supabaseUrl).toBe(
    'https://abc.supabase.co',
  )
  expect(() => loadConfig({ ...validEnv, SUPABASE_URL: undefined })).toThrow(
    /SUPABASE_URL: must be an http\(s\) URL/,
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
  const config = loadConfig({
    ...validEnv,
    PORT: '',
    USDA_API_KEY: '',
    OPEN_FOOD_FACTS_CONTACT: '',
    DATABASE_URL: '',
  })
  expect(config.port).toBe(4000)
  expect(config.usdaApiKey).toBeUndefined()
  expect(config.openFoodFactsContact).toBeUndefined()
  expect(config.databaseUrl).toBeUndefined()

  expect(() => loadConfig({ ...validEnv, AI_SERVICE_TOKEN: '' })).toThrow(/AI_SERVICE_TOKEN/)
})

test('OPEN_FOOD_FACTS_CONTACT is trimmed, and refused when it cannot go in a User-Agent header', () => {
  const contact = (value: string) => loadConfig({ ...validEnv, OPEN_FOOD_FACTS_CONTACT: value })

  expect(contact(' ops@example.com ').openFoodFactsContact).toBe('ops@example.com')
  expect(contact('https://github.com/example/app').openFoodFactsContact).toBe(
    'https://github.com/example/app',
  )
  for (const value of ['ops@exämple.com', 'ops@example.com\r\nX-Injected: 1', ' ']) {
    expect(() => contact(value)).toThrow(
      /OPEN_FOOD_FACTS_CONTACT: must be an email address or a URL/,
    )
  }
})

test('optional integration settings are format-checked when present', () => {
  const error = captureError(() =>
    loadConfig({ ...validEnv, DATABASE_URL: 'mysql://user:hunter2@db/app' }),
  )

  expect(error.message).toContain('DATABASE_URL: must be a postgres:// or postgresql:// URL')
  expect(error.message).not.toContain('hunter2')
})

test('a database password with a bare % is refused at startup, before postgres.js throws on it', () => {
  const url = (password: string) => `postgresql://postgres:${password}@127.0.0.1:54322/db`
  const error = captureError(() => loadConfig({ ...validEnv, DATABASE_URL: url('100%') }))

  expect(error.message).toContain('DATABASE_URL: must percent-encode special characters')
  expect(error.message).not.toContain('100%')
  expect(loadConfig({ ...validEnv, DATABASE_URL: url('100%25') }).databaseUrl).toBe(url('100%25'))
})

function captureError(run: () => unknown): Error {
  try {
    run()
  } catch (error) {
    if (error instanceof Error) return error
  }
  throw new Error('expected an Error to be thrown')
}
